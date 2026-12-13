import { securityRateLimit } from '@/lib/security-rate-limit'
import { createHash } from 'node:crypto'
import { journeyRef, saveVerifiedMastery } from '@/lib/journey-server'
import { verifiedDifficultyXp, difficultyFactor } from '@/lib/journey'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { isVerifiedAnswer, emergencyXpQuestion } from '@/lib/xp-integrity'
import { missionMatch, countSelectedAnswers, uniqueMissionAnswers } from '@/lib/daily-missions-core'
import { recordDailyMissionMatch } from '@/lib/daily-mission-receipts'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminFirestore, getAdminAuth } from '@/lib/firebase-admin'
import { FieldValue } from 'firebase-admin/firestore'
import { calculateLevelProgress } from '@/lib/progression'
import { ECONOMY_CONFIG, calculateLevelUpCoinReward, calculateMatchCoinReward } from '@/lib/economy'
import { QuestionRegistry } from '@/lib/question-system/registry'
import {
  computeCategoryBreakdownFromAnswers,
  getCanonicalCategory,
  type MatchAnswerPayload,
} from '@/lib/category-registry'
import { readCategoryStats, longestCorrectStreak, count } from '@/lib/achievement-progress'
import { extractUserXp, extractUserCoins } from '@/lib/economy-helpers'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Não autorizado. Token em falta.' }, { status: 401 })
    }

    const idToken = authHeader.split('Bearer ')[1]
    const adminAuth = getAdminAuth()
    const decodedToken = await verifyPlayerSession(request, idToken).catch(() => null)

    if (!decodedToken || !decodedToken.uid) {
      return NextResponse.json({ error: 'Sessão inválida ou expirada.' }, { status: 401 })
    }

    const userId = decodedToken.uid
    const limited = await securityRateLimit('quiz-complete', userId, 30, 600)
    if (limited) return limited
    const body = await request.json().catch(() => ({}))
    const {
      gameId,
      categorySlug = 'portugal',
      categoryName = 'Portugal',
      matchType = 'solo_quiz',
      answers = [],
      score: clientScore = 0,
      correctCount: clientCorrectCount,
      totalQuestions: clientTotalQuestions,
      bestStreak = 0,
      difficultyMultiplier = 1,
      district,
      city,
      timeSpent = 0,
    } = body

    if (typeof gameId !== 'string' || !gameId || gameId.includes('/') || gameId.length > 200) {
      return NextResponse.json({ error: 'gameId obrigatório.' }, { status: 400 })
    }

    // 1. Validação e Enriquecimento das Respostas
    let correctCount = 0
    let evaluatedScore = 0
    const answeredIds: string[] = []
    const enrichedAnswers: MatchAnswerPayload[] = []
    const correctTiers: unknown[] = []

    const seenQuestions = new Set<string>()
    let registry: QuestionRegistry | null = null
    try {
      registry = QuestionRegistry.getInstance()
    } catch {
      registry = null
    }

    if (Array.isArray(answers) && answers.length > 0) {
      for (const ans of answers.slice(0, 10)) {
        const qId = String(ans?.questionId || '')
        if (!qId || seenQuestions.has(qId)) continue
        seenQuestions.add(qId)
        const canonicalQ = registry?.getQuestionById(qId) || emergencyXpQuestion(qId)
        if (!canonicalQ) continue
        answeredIds.push(qId)
        const isCorrect = isVerifiedAnswer(canonicalQ, ans)

        if (isCorrect) {
          correctCount++
          correctTiers.push(registry?.getQuestionById(qId)?.difficulty ?? 1)
          evaluatedScore += 100
        }

        enrichedAnswers.push({
          questionId: qId,
          categoryId: canonicalQ.category || categorySlug,
          subcategory: canonicalQ?.subcategory,
          prompt: canonicalQ?.question || ans.prompt,
          selectedOption: ans.selectedOption,
          isCorrect,
          timeSpentSeconds: ans.timeSpentSeconds,
        })
      }
    }

    // No client-provided XP, correct count or score can award experience.
    if (!registry || enrichedAnswers.length < 1) {
      return NextResponse.json({error: 'Não foi possível validar as respostas.'}, {status: 422})
    }
    const finalCorrectCount = correctCount
    const finalTotalQuestions = enrichedAnswers.length
    const finalScore = evaluatedScore
    const xpReward = verifiedDifficultyXp(correctTiers)
    const difficultyBonus = correctTiers.length ? correctTiers.reduce<number>((sum,tier)=>sum+difficultyFactor(tier),0)/correctTiers.length : 1
    const coinReward = Math.round(difficultyBonus * calculateMatchCoinReward({
      correctCount: finalCorrectCount,
      totalQuestions: finalTotalQuestions,
      bestStreak: longestCorrectStreak(enrichedAnswers),
      difficulty: 1,
    }))

    const db = getAdminFirestore()
    const userRef = db.collection('users').doc(userId)
    const publicProfileRef = db.collection('publicProfiles').doc(userId)
    const gameRef = db.collection('games').doc(String(gameId))
    const rewardRef = userRef.collection('match_rewards').doc(String(gameId))
    // Short-term replay guard independent of a client-supplied game identifier.
    const fingerprint = createHash('sha256').update(JSON.stringify([...answeredIds].sort())).digest('hex')
    const replayRef = userRef.collection('soloRewardFingerprints').doc(fingerprint)

    const result = await db.runTransaction(async (transaction: any) => {
      // 2.1 Verificação de Idempotência: Se o jogo ou recompensa já foi processado
      const [gameSnap, rewardSnap, userSnap, journeySnap, replaySnap] = await Promise.all([
        transaction.get(gameRef),
        transaction.get(rewardRef),
        transaction.get(userRef),
        transaction.get(journeyRef(db,userId)),
        transaction.get(replayRef),
      ])

      const existingGame = gameSnap.data() || {}
      if (gameSnap.exists && existingGame.userId && existingGame.userId !== userId) {
        throw new Error('Partida pertence a outro jogador.')
      }
      if (rewardSnap.exists || existingGame.processed === true) {
        const persisted = rewardSnap.data() || existingGame
        const current = userSnap.data() || persisted
        const currentXp = extractUserXp(current, persisted.newTotalXp || 0)
        const currentCoins = extractUserCoins(current, persisted.newTotalCoins || 0)
        const currentLevel = calculateLevelProgress(currentXp).currentLevel.level
        return {
          alreadyProcessed: true, matchId: String(gameId),
          newTotalXp: currentXp, oldXp: currentXp,
          newTotalCoins: currentCoins, oldCoins: currentCoins,
          newLevel: currentLevel, oldLevel: currentLevel, leveledUp: false,
          xpReward: persisted.xpEarned || 0, coinReward: persisted.coinsEarned || 0,
          newStreak: current.streak || 0, oldStreak: current.streak || 0,
          correctCount: persisted.correctAnswers ?? finalCorrectCount,
          totalCount: persisted.totalQuestions ?? finalTotalQuestions,
          masteryAdvancements: persisted.masteryAdvancements || [],
        }
      }
      if (!userSnap.exists) throw new Error('Perfil ainda não disponível.')
      const userData = userSnap.data() || {}
      const masteryAdvancements = saveVerifiedMastery(transaction,db,userId,journeySnap,enrichedAnswers)
      const currentXp = extractUserXp(userData, 0)
      const currentCoins = extractUserCoins(userData, ECONOMY_CONFIG.INITIAL_BONUS_COINS)
      const oldLevel = calculateLevelProgress(currentXp).currentLevel.level

      const newTotalXp = currentXp + xpReward
      const levelProgress = calculateLevelProgress(newTotalXp)
      const newLevel = levelProgress.currentLevel.level
      const leveledUp = newLevel > oldLevel
      const levelUpCoins = leveledUp ? calculateLevelUpCoinReward(oldLevel, newLevel) : 0

      const totalAwardedCoins = coinReward + levelUpCoins
      const newTotalCoins = currentCoins + totalAwardedCoins

      // Sequência Diária (Streak)
      const todayStr = new Date().toISOString().slice(0, 10)
      const lastDate = typeof userData.lastPlayedDate === 'string' ? userData.lastPlayedDate : ''
      const currentStreak = typeof userData.streak === 'number' ? userData.streak : 0
      let nextStreak = currentStreak

      if (lastDate === todayStr) {
        nextStreak = currentStreak > 0 ? currentStreak : 1
      } else {
        const yesterday = new Date()
        yesterday.setDate(yesterday.getDate() - 1)
        const yesterdayStr = yesterday.toISOString().slice(0, 10)
        nextStreak = lastDate === yesterdayStr ? currentStreak + 1 : 1
      }

      // Estatísticas de Categorias
      const catStats = readCategoryStats(userData)
      const categoryBreakdown = computeCategoryBreakdownFromAnswers(
        enrichedAnswers.length > 0
          ? enrichedAnswers
          : [
              {
                questionId: 'match_solo',
                categoryId: categorySlug,
                isCorrect: true,
              },
            ],
        categorySlug
      )

      if (enrichedAnswers.length === 0) {
        const canonicalKey = getCanonicalCategory(categorySlug)
        categoryBreakdown[canonicalKey] = {
          totalQuestions: finalTotalQuestions,
          correctAnswers: finalCorrectCount,
          score: finalScore,
          gamesPlayed: 1,
        }
      }

      const updatedCategoryStatsMap: Record<string, any> = { ...catStats }
      for (const [catKey, inc] of Object.entries(categoryBreakdown)) {
        const curCat = catStats[catKey] || {
          totalQuestions: 0,
          correctAnswers: 0,
          total: 0,
          correct: 0,
          gamesPlayed: 0,
          score: 0,
        }
        const newTotal = (curCat.totalQuestions || curCat.total || 0) + inc.totalQuestions
        const newCorrect = (curCat.correctAnswers || curCat.correct || 0) + inc.correctAnswers
        const newGames = (curCat.gamesPlayed || 0) + (inc.gamesPlayed || 1)
        const newCatScore = (curCat.score || 0) + inc.score

        updatedCategoryStatsMap[catKey] = {
          totalQuestions: newTotal,
          correctAnswers: newCorrect,
          total: newTotal,
          correct: newCorrect,
          gamesPlayed: newGames,
          score: newCatScore,
          accuracy: newTotal > 0 ? Math.round((newCorrect / newTotal) * 100) : 0,
        }
      }

      if (Number(replaySnap.data()?.awardedAt || 0) > Date.now() - 24*60*60*1000) throw new Error('REPEATED_QUIZ_RECEIPT')
      transaction.set(replayRef,{awardedAt:Date.now(),expiresAt:new Date(Date.now()+24*60*60*1000)})
      const userUpdatePayload: Record<string, any> = {
        uid: userId,
        xp: newTotalXp,
        coins: FieldValue.increment(totalAwardedCoins),
        euros: FieldValue.increment(totalAwardedCoins),
        acordas: FieldValue.increment(totalAwardedCoins),
        moedas: FieldValue.increment(totalAwardedCoins),
        level: newLevel,
        streak: nextStreak,
        lastPlayedDate: todayStr,
        gamesPlayed: FieldValue.increment(1),
        questionsAnswered: FieldValue.increment(finalTotalQuestions),
        correctAnswers: FieldValue.increment(finalCorrectCount),
        incorrectAnswers: FieldValue.increment(Math.max(0, finalTotalQuestions - finalCorrectCount)),
        totalQuestions: FieldValue.increment(finalTotalQuestions),
        'stats.totalGames': FieldValue.increment(1),
        'stats.totalQuestions': FieldValue.increment(finalTotalQuestions),
        'stats.correctAnswers': FieldValue.increment(finalCorrectCount),
        'stats.incorrectAnswers': FieldValue.increment(Math.max(0, finalTotalQuestions - finalCorrectCount)),
        'stats.totalScore': FieldValue.increment(finalScore),
        'stats.totalXp': newTotalXp,
        lastPlayedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      }

      // Save real nested category values; set(merge) treats dotted keys literally.
      userUpdatePayload.categoryStats = updatedCategoryStatsMap
      const observedBest = enrichedAnswers.length > 0 ? longestCorrectStreak(enrichedAnswers) : 0
      const missionAnswers = uniqueMissionAnswers(enrichedAnswers)
      const actuallyAnswered = missionAnswers.length ? countSelectedAnswers(missionAnswers) : finalTotalQuestions
      const missionCorrect = missionAnswers.length ? missionAnswers.filter(a=>a.isCorrect && a.selectedOption).length : finalCorrectCount
      const missionBest = longestCorrectStreak(missionAnswers)
      recordDailyMissionMatch(transaction, db, userId, missionMatch(String(gameId), 'normal', categorySlug, actuallyAnswered, missionCorrect, missionBest))
      userUpdatePayload.bestStreak = Math.max(count(userData.bestStreak), observedBest)
      if (getCanonicalCategory(categorySlug) === 'maluco') {
        userUpdatePayload.malucoGamesPlayed = count(userData.malucoGamesPlayed ?? catStats.maluco?.gamesPlayed) + 1
        userUpdatePayload.malucoCorrectAnswers = count(userData.malucoCorrectAnswers ?? catStats.maluco?.correctAnswers ?? catStats.maluco?.correct) + finalCorrectCount
      }

      if (answeredIds.length > 0) {
        userUpdatePayload.answeredQuestionIds = FieldValue.arrayUnion(...answeredIds.slice(0, 100))
      }

      if (matchType === 'conquista_distrito') {
        userUpdatePayload.districtPoints = FieldValue.increment(xpReward)
        userUpdatePayload.districtGamesPlayed = FieldValue.increment(1)
      } else if (matchType === 'desafio_cidade') {
        userUpdatePayload.cityPoints = FieldValue.increment(xpReward)
        userUpdatePayload.cityGamesPlayed = FieldValue.increment(1)
      }

      // Atualizar documento do utilizador (merge: true previne destruição de campos)
      if (userSnap.exists) transaction.update(userRef, userUpdatePayload)
      else {
        const { ['stats.totalGames']: _g, ['stats.totalQuestions']: _q, ['stats.correctAnswers']: _c,
          ['stats.incorrectAnswers']: _i, ['stats.totalScore']: _s, ['stats.totalXp']: _x, ...initial } = userUpdatePayload
        transaction.set(userRef, { ...initial, stats: { totalGames: 1, totalQuestions: finalTotalQuestions, correctAnswers: finalCorrectCount, incorrectAnswers: Math.max(0, finalTotalQuestions - finalCorrectCount), totalScore: finalScore, totalXp: xpReward } })
      }

      // Atualizar Perfil Público (SSOT para Rankings - Atómico para Concorrência)
      transaction.set(
        publicProfileRef,
        {
          uid: userId,
          displayName: userData.displayName || userData.name || decodedToken.name || 'Jogador',
          photoURL: userData.photoURL || userData.avatar || null,
          district: userData.district || district || 'Portugal',
          city: userData.city || city || '',
          level: newLevel,
          xp: newTotalXp,
          gamesPlayed: FieldValue.increment(1),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      )

      // Registar Transação Económica se foram ganhas moedas
      if (totalAwardedCoins > 0) {
        const txRef = userRef.collection('transactions').doc()
        transaction.set(txRef, {
          id: txRef.id,
          userId,
          type: 'earn',
          amount: totalAwardedCoins,
          reason: `Quiz: ${categorySlug} (${finalCorrectCount}/${finalTotalQuestions} corretas)`,
          matchId: String(gameId),
          createdAt: FieldValue.serverTimestamp(),
        })
      }

      // Registar Transação Canónica de XP (Rastreabilidade)
      const xpTxRef = userRef.collection('xp_transactions').doc(String(gameId))
      transaction.set(
        xpTxRef,
        {
          id: `solo_${gameId}`,
          userId,
          amount: xpReward,
          sourceType: 'solo_quiz',
          sourceId: categorySlug,
          matchId: String(gameId),
          createdAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      )

      // Registar recompensa para idempotência
      transaction.set(
        rewardRef,
        {
          matchId: String(gameId),
          userId,
          gameType: 'normal',
          matchType,
          categorySlug,
          score: finalScore,
          correctAnswers: finalCorrectCount,
          totalQuestions: finalTotalQuestions,
          xpEarned: xpReward,
          masteryAdvancements,
          coinsEarned: totalAwardedCoins,
          oldXp: currentXp,
          newTotalXp,
          oldCoins: currentCoins,
          newTotalCoins,
          oldLevel,
          newLevel,
          oldStreak: currentStreak,
          newStreak: nextStreak,
          bestStreak: observedBest,
          questionsAnswered: actuallyAnswered,
          processed: true,
          processedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      )

      // Marcar partida como processada atomicamente
      transaction.set(
        gameRef,
        {
          id: String(gameId),
          userId,
          category: categorySlug,
          categoryName,
          correctAnswers: finalCorrectCount,
          totalQuestions: finalTotalQuestions,
          score: finalScore,
          xpEarned: xpReward,
          masteryAdvancements,
          coinsEarned: totalAwardedCoins,
          newTotalXp,
          newTotalCoins,
          newLevel,
          bestStreak: observedBest,
          questionsAnswered: actuallyAnswered,
          processed: true,
          processedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      )

      // Registo de log server-side estrito conforme exigido
      console.log(`[GAME_COMPLETE]\nuid=${userId}\nmatchId=${gameId}\nxpBefore=${currentXp}\nxpEarned=${xpReward}\nxpAfter=${newTotalXp}\npersisted=true`)

      return {
        alreadyProcessed: false,
        matchId: String(gameId),
        newTotalXp,
        newTotalCoins,
        newLevel,
        oldLevel,
        oldXp: currentXp,
        oldCoins: currentCoins,
        leveledUp,
        xpReward,
        coinReward: totalAwardedCoins,
        newStreak: nextStreak,
        oldStreak: currentStreak,
        correctCount: finalCorrectCount,
        totalCount: finalTotalQuestions,
        categoryStats: updatedCategoryStatsMap,
        masteryAdvancements,
      }
    })

    return NextResponse.json({
      success: true,
      data: result,
    })
  } catch (error: any) {
    if (error?.message === 'REPEATED_QUIZ_RECEIPT') return NextResponse.json({success:false,code:'REPEATED_QUIZ_RECEIPT',error:'Esta sequência de perguntas já foi recompensada.'},{status:409})
    console.error('[API QUIZ COMPLETE ERROR]', 'Falha ao confirmar resultado')
    return NextResponse.json({ error: 'Erro ao processar resultado do quiz.' }, { status: 500 })
  }
}
