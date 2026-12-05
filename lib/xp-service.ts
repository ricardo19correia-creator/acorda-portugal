import { readCategoryStats, longestCorrectStreak, count } from '@/lib/achievement-progress'
import { doc, runTransaction, serverTimestamp, increment, arrayUnion } from 'firebase/firestore'
import { db, auth } from '@/lib/firebase'
import { calculateLevelProgress } from '@/lib/progression'
import { calculateLevelUpCoinReward, calculateMatchCoinReward, ECONOMY_CONFIG } from '@/lib/economy'
import type { UserProfile } from '@/lib/game-data'
import {
  computeCategoryBreakdownFromAnswers,
  getCanonicalCategory,
  type MatchAnswerPayload,
} from '@/lib/category-registry'
import { extractUserXp } from '@/lib/economy-helpers'
import { getLisbonDateString } from '@/lib/events-service'


export interface AwardMatchRewardParams {
  userId: string
  matchId: string
  categorySlug: string
  categoryName?: string
  matchType?: 'solo_quiz' | 'duel_1v1' | 'conquista_distrito' | 'desafio_cidade' | 'modo_aleatorio'
  gameType?: 'normal' | 'event' | '1v1' | 'multiplayer'
  eventId?: string | null
  district?: string
  city?: string
  correctAnswers: number
  totalQuestions: number
  score: number
  bestStreak?: number
  difficultyMultiplier?: number
  isWinner?: boolean
  isDraw?: boolean
  answeredQuestionIds?: string[]
  answers?: MatchAnswerPayload[]
}

export interface UnlockedAchievementInfo {
  id: string
  title: string
  icon: string
  description?: string
}

export interface CompletedMissionInfo {
  id: string
  title: string
  reward: string
}

export interface MatchRewardOutcome {
  alreadyProcessed: boolean
  matchId: string
  xpEarned: number
  coinsEarned: number
  oldXp: number
  newTotalXp: number
  oldCoins: number
  newTotalCoins: number
  oldLevel: number
  newLevel: number
  leveledUp: boolean
  levelTitle: string
  oldStreak: number
  newStreak: number
  unlockedAchievements: UnlockedAchievementInfo[]
  completedMissions: CompletedMissionInfo[]
  categoryStats?: Record<string, any>
  dailyMissions?: any
}

// In-memory cache de matchIds processados no cliente para resposta e retry instantâneos
const clientProcessedMatches = new Map<string, MatchRewardOutcome>()

/**
 * Atribui XP e moedas de forma estritamente ATÓMICA e IDEMPOTENTE no Firestore.
 * 
 * Garante:
 * 1. Idempotência por matchId: nunca atribui XP duas vezes para a mesma partida.
 * 2. Transação Firestore segura contra concorrência.
 * 3. Sincronização imediata de cache local (localStorage) e eventos de perfil.
 * 4. Logs forenses estruturados ([GAME], [XP], [PROFILE]).
 */
export async function awardMatchReward(params: AwardMatchRewardParams): Promise<MatchRewardOutcome> {
  const {
    userId,
    matchId,
    categorySlug,
    categoryName = 'Portugal',
    matchType = 'solo_quiz',
    gameType = 'normal',
    eventId = null,
    district,
    city,
    correctAnswers,
    totalQuestions,
    score,
    bestStreak = 0,
    difficultyMultiplier = 1,
    isWinner,
    isDraw,
    answeredQuestionIds = [],
    answers = [],
  } = params

  if (!userId || !matchId) {
    throw new Error('userId e matchId são obrigatórios para atribuir recompensa.')
  }

  // Bloqueio Absoluto: Utilizador sem sessão nunca pode receber XP ou moedas
  if (!auth?.currentUser || !auth.currentUser.uid || auth.currentUser.uid !== userId) {
    throw new Error('Não autorizado: apenas utilizadores autenticados podem receber recompensas de jogo.')
  }

  console.log(`[GAME] MATCH_COMPLETE (id: ${matchId}, type: ${matchType}, correct: ${correctAnswers}/${totalQuestions}, score: ${score})`)

  // 1. Verificação rápida em memória no cliente
  if (clientProcessedMatches.has(matchId)) {
    console.log(`[XP] REWARD_ALREADY_PROCESSED (in-memory matchId: ${matchId})`)
    return clientProcessedMatches.get(matchId)!
  }

  // 2. Tentar submeter prioritariamente para a API Server-Authoritative /api/quiz/complete
  if (gameType === 'normal' && matchType !== 'duel_1v1') {
    try {
      const currentUser = auth?.currentUser
      if (currentUser && typeof window !== 'undefined') {
        const idToken = await currentUser.getIdToken(false).catch(() => null)
        if (idToken) {
          console.log(`[XP] A submeter partida ${matchId} para /api/quiz/complete...`)
          const apiRes = await fetch('/api/quiz/complete', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              gameId: matchId,
              categorySlug,
              categoryName,
              matchType,
              score,
              correctCount: correctAnswers,
              totalQuestions,
              bestStreak,
              difficultyMultiplier,
              district,
              city,
              answers:
                Array.isArray(answers) && answers.length > 0
                  ? answers
                  : answeredQuestionIds.map((qid) => ({ questionId: qid, isCorrect: true })),
            }),
          }).catch(() => null)

          if (apiRes && apiRes.ok) {
            const resJson = await apiRes.json().catch(() => null)
            if (resJson && resJson.success && resJson.data) {
              const serverData = resJson.data
              console.log('[XP] Recompensa confirmada pelo servidor:', serverData)

              const outcome: MatchRewardOutcome = {
                alreadyProcessed: Boolean(serverData.alreadyProcessed),
                matchId,
                xpEarned: serverData.xpReward,
                coinsEarned: serverData.coinReward,
                oldXp: serverData.oldXp ?? Math.max(0, (serverData.newTotalXp || 0) - (serverData.xpReward || 0)),
                newTotalXp: serverData.newTotalXp,
                oldCoins: serverData.oldCoins ?? Math.max(0, (serverData.newTotalCoins || 0) - (serverData.coinReward || 0)),
                newTotalCoins: serverData.newTotalCoins,
                oldLevel: serverData.oldLevel ?? calculateLevelProgress(serverData.oldXp || 0).currentLevel.level,
                newLevel: serverData.newLevel,
                leveledUp: Boolean(serverData.leveledUp),
                levelTitle: calculateLevelProgress(serverData.newTotalXp).currentLevel.title,
                oldStreak: serverData.oldStreak || 0,
                newStreak: serverData.newStreak || 1,
                unlockedAchievements: serverData.unlockedAchievements || [],
                completedMissions: serverData.completedMissions || [],
                categoryStats: serverData.categoryStats,
              }

              clientProcessedMatches.set(matchId, outcome)

              if (typeof window !== 'undefined') {
                try {
                  localStorage.setItem('user_xp', String(outcome.newTotalXp))
                  localStorage.setItem('user_level', String(outcome.newLevel))
                  localStorage.setItem('user_coins', String(outcome.newTotalCoins))
                  localStorage.setItem('user_euros', String(outcome.newTotalCoins))
                  localStorage.setItem('user_streak', String(outcome.newStreak))
                  localStorage.setItem(`match_reward_${matchId}`, '1')
                } catch {}

                window.dispatchEvent(new CustomEvent('balance_updated', { detail: { coins: outcome.newTotalCoins } }))
                window.dispatchEvent(
                  new CustomEvent('profile_updated', {
                    detail: {
                      xp: outcome.newTotalXp,
                      level: outcome.newLevel,
                      coins: outcome.newTotalCoins,
                      euros: outcome.newTotalCoins,
                      streak: outcome.newStreak,
                      gamesPlayed: 1,
                      correctAnswers,
                      questionsAnswered: totalQuestions,
                      bestStreak,
                      categoryStats: outcome.categoryStats,
                    },
                  })
                )
              }

              return outcome
            }
          }
        }
      }
    } catch (apiErr) {
      console.warn('[XP] Falha ao comunicar com /api/quiz/complete, a executar fallback local Firestore:', apiErr)
    }
  }

  // 3. Cálculo determinístico da recompensa (Fallback local e Duelos 1v1)
  let calculatedXp = 0
  let calculatedCoins = 0

  if (matchType === 'duel_1v1') {
    calculatedXp = isWinner ? 300 : isDraw ? 150 : 100
    const baseWinCoins = ECONOMY_CONFIG.MATCH_REWARDS.BASE_WIN_COINS
    calculatedCoins = isWinner ? baseWinCoins + ECONOMY_CONFIG.MATCH_REWARDS.PERFECT_SCORE_BONUS : isDraw ? baseWinCoins : 5
  } else {
    // Solo Quiz
    const baseMatchXp = correctAnswers * 50 + Math.round(score / 10)
    calculatedXp = Math.max(10, Math.round(baseMatchXp * difficultyMultiplier))

    calculatedCoins = calculateMatchCoinReward({
      correctCount: correctAnswers,
      totalQuestions,
      bestStreak,
      difficulty: difficultyMultiplier,
    })
  }

  console.log(`[XP] CALCULATED (xp: +${calculatedXp}, coins: +${calculatedCoins}, matchId: ${matchId})`)
  console.log(`[XP] PERSIST_START (userId: ${userId}, matchId: ${matchId})`)

  const userRef = doc(db, 'users', userId)
  const rewardRef = doc(db, 'users', userId, 'match_rewards', matchId)
  const publicProfileRef = doc(db, 'publicProfiles', userId)
  const gameRef = doc(db, 'games', matchId)

  try {
    const outcome = await runTransaction(db, async (transaction) => {
      // A. Todas as leituras CONCORRENTES no início da transação (exigência estrita do Firestore)
      const [rewardSnap, userSnap, publicProfileSnap, gameSnap] = await Promise.all([
        transaction.get(rewardRef),
        transaction.get(userRef),
        transaction.get(publicProfileRef),
        transaction.get(gameRef),
      ])

      if (rewardSnap.exists()) {
        const rData = rewardSnap.data() || {}
        console.log(`[XP] REWARD_ALREADY_PROCESSED (firestore matchId: ${matchId})`)
        const existingOutcome: MatchRewardOutcome = {
          alreadyProcessed: true,
          matchId,
          xpEarned: typeof rData.xpEarned === 'number' ? rData.xpEarned : calculatedXp,
          coinsEarned: typeof rData.coinsEarned === 'number' ? rData.coinsEarned : calculatedCoins,
          oldXp: typeof rData.oldXp === 'number' ? rData.oldXp : 0,
          newTotalXp: typeof rData.newTotalXp === 'number' ? rData.newTotalXp : (rData.oldXp || 0) + calculatedXp,
          oldCoins: typeof rData.oldCoins === 'number' ? rData.oldCoins : 0,
          newTotalCoins: typeof rData.newTotalCoins === 'number' ? rData.newTotalCoins : (rData.oldCoins || 0) + calculatedCoins,
          oldLevel: typeof rData.oldLevel === 'number' ? rData.oldLevel : 1,
          newLevel: typeof rData.newLevel === 'number' ? rData.newLevel : 1,
          leveledUp: (rData.newLevel || 1) > (rData.oldLevel || 1),
          levelTitle: calculateLevelProgress(rData.newTotalXp || 0).currentLevel.title,
          oldStreak: typeof rData.oldStreak === 'number' ? rData.oldStreak : 0,
          newStreak: typeof rData.newStreak === 'number' ? rData.newStreak : 1,
          unlockedAchievements: Array.isArray(rData.unlockedAchievements) ? rData.unlockedAchievements : [],
          completedMissions: Array.isArray(rData.completedMissions) ? rData.completedMissions : [],
        }
        return existingOutcome
      }

      // B. Processar dados do utilizador atual
      const userData = userSnap.exists() ? (userSnap.data() as Partial<UserProfile>) : {}

      const currentXp = extractUserXp(userData, 0)
      const currentCoins = typeof userData.coins === 'number' ? userData.coins : (typeof userData.euros === 'number' ? userData.euros : 50)
      const oldLevel = calculateLevelProgress(currentXp).currentLevel.level

      // C. Novo Total e Subida de Nível
      const nextTotalXp = currentXp + calculatedXp
      const levelProg = calculateLevelProgress(nextTotalXp)
      const newLevel = levelProg.currentLevel.level
      const leveledUp = newLevel > oldLevel

      const levelUpBonusCoins = leveledUp ? calculateLevelUpCoinReward(oldLevel, newLevel) : 0
      const totalAwardedCoins = calculatedCoins + levelUpBonusCoins
      const nextTotalCoins = currentCoins + totalAwardedCoins

      // D. Cálculo de Sequência Diária (Streak em dias consecutivos no fuso de Portugal Continental)
      const todayStr = getLisbonDateString()
      const lastDate = typeof (userData as any).lastPlayedDate === 'string' ? (userData as any).lastPlayedDate : ''
      const currentStreak = typeof userData.streak === 'number' ? userData.streak : 0
      let nextStreak = currentStreak

      if (lastDate === todayStr) {
        nextStreak = currentStreak > 0 ? currentStreak : 1
      } else {
        const lisbonNow = new Date()
        lisbonNow.setDate(lisbonNow.getDate() - 1)
        const yesterdayStr = getLisbonDateString(lisbonNow)
        if (lastDate === yesterdayStr) {
          nextStreak = currentStreak + 1
        } else {
          nextStreak = 1
        }
      }

      // E. Atualização estatística de categorias (granular por pergunta com suporte canónico)
      const existingCategoryStats = readCategoryStats(userData)
      const categoryBreakdown = computeCategoryBreakdownFromAnswers(
        Array.isArray(answers) && answers.length > 0
          ? answers
          : [
              {
                questionId: 'match_fallback',
                categoryId: categorySlug,
                isCorrect: true,
              },
            ],
        categorySlug,
      )

      // Se answers estava vazio (chamada legada ou fallback), ajustar contadores com os valores reais da partida
      if (!Array.isArray(answers) || answers.length === 0) {
        const canonicalKey = getCanonicalCategory(categorySlug)
        categoryBreakdown[canonicalKey] = {
          totalQuestions,
          correctAnswers,
          score,
          gamesPlayed: 1,
        }
      }

      const updatedCategoryStatsMap: Record<string, any> = { ...existingCategoryStats }

      for (const [catKey, inc] of Object.entries(categoryBreakdown)) {
        const curCat = existingCategoryStats[catKey] || {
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
        const newScore = (curCat.score || 0) + inc.score

        const updatedCat = {
          totalQuestions: newTotal,
          correctAnswers: newCorrect,
          total: newTotal,
          correct: newCorrect,
          gamesPlayed: newGames,
          score: newScore,
          accuracy: newTotal > 0 ? Math.round((newCorrect / newTotal) * 100) : 0,
          lastPlayedAt: todayStr,
        }

        updatedCategoryStatsMap[catKey] = updatedCat
      }

      // F. Verificação de Conquistas alcançadas nesta partida
      const existingAchievements = Array.isArray(userData.unlockedAchievements) ? userData.unlockedAchievements : []
      const newlyUnlocked: UnlockedAchievementInfo[] = []

      const totalGamesAfter = (userData.gamesPlayed || 0) + 1
      const totalQuestionsAfter = (userData.questionsAnswered || 0) + totalQuestions
      const totalCorrectAfter = (userData.correctAnswers || 0) + correctAnswers

      if (!existingAchievements.includes('ach_primeiros_passos') && totalGamesAfter >= 1) {
        newlyUnlocked.push({ id: 'ach_primeiros_passos', title: 'Primeiros Passos', icon: '🎯', description: 'Concluíste a tua primeira partida de quiz!' })
      }
      if (!existingAchievements.includes('ach_aprendiz_lusitano') && totalQuestionsAfter >= 25) {
        newlyUnlocked.push({ id: 'ach_aprendiz_lusitano', title: 'Aprendiz Lusitano', icon: '📚', description: 'Respondeste a 25 perguntas no total!' })
      }
      if (!existingAchievements.includes('ach_sabio_nacao') && totalQuestionsAfter >= 100) {
        newlyUnlocked.push({ id: 'ach_sabio_nacao', title: 'Sábio da Nação', icon: '🧠', description: 'Respondeste a 100 perguntas!' })
      }
      if (!existingAchievements.includes('ach_nivel_5') && newLevel >= 5) {
        newlyUnlocked.push({ id: 'ach_nivel_5', title: 'Veterano em Ascensão', icon: '⚡', description: 'Alcançaste o Nível 5!' })
      }
      if (!existingAchievements.includes('ach_nivel_10') && newLevel >= 10) {
        newlyUnlocked.push({ id: 'ach_nivel_10', title: 'Lenda Viva', icon: '🌟', description: 'Alcançaste o Nível 10!' })
      }
      if (!existingAchievements.includes('ach_sequencia_ouro') && nextStreak >= 7) {
        newlyUnlocked.push({ id: 'ach_sequencia_ouro', title: 'Fidelidade de Ouro', icon: '🔥', description: '7 dias consecutivos de jogo!' })
      }

      // G. Sincronização e Verificação de Missões Diárias Reais (Fuso de Portugal Continental)
      const rawDailyMissions = (userData as any).dailyMissions
      const isSameLisbonDay = rawDailyMissions?.date === todayStr
      const prevDailyQuestions = isSameLisbonDay ? (Number(rawDailyMissions?.questionsAnswered) || 0) : 0
      const prevDailyCorrect = isSameLisbonDay ? (Number(rawDailyMissions?.correctAnswers) || 0) : 0
      const prevDailyMatches = isSameLisbonDay ? (Number(rawDailyMissions?.matchesPlayed) || 0) : 0
      const prevDailyStreak = isSameLisbonDay ? (Number(rawDailyMissions?.bestStreak) || 0) : 0
      const prevDailyClaimed: Record<string, boolean> = isSameLisbonDay && rawDailyMissions?.claimed ? rawDailyMissions.claimed : {}

      const nextDailyQuestions = prevDailyQuestions + totalQuestions
      const nextDailyCorrect = prevDailyCorrect + correctAnswers
      const nextDailyMatches = prevDailyMatches + 1
      const nextDailyStreak = Math.max(prevDailyStreak, bestStreak || 0)

      const updatedDailyMissions = {
        date: todayStr,
        questionsAnswered: nextDailyQuestions,
        correctAnswers: nextDailyCorrect,
        matchesPlayed: nextDailyMatches,
        bestStreak: nextDailyStreak,
        claimed: prevDailyClaimed,
      }

      const completedMissions: CompletedMissionInfo[] = []
      if (nextDailyQuestions >= 10 && prevDailyQuestions < 10) {
        completedMissions.push({ id: 'daily_questions_10', title: 'Responder a 10 Perguntas', reward: '+100 XP • +50 Acordas' })
      }
      if (nextDailyStreak >= 5 && prevDailyStreak < 5) {
        completedMissions.push({ id: 'daily_streak_5', title: 'Acertar 5 Seguidas', reward: '+150 XP • +75 Acordas' })
      }
      if (nextDailyMatches >= 3 && prevDailyMatches < 3) {
        completedMissions.push({ id: 'daily_matches_3', title: 'Jogar 3 Partidas', reward: '+200 XP • +100 Acordas' })
      }

      const effectiveGameType = gameType || (matchType === 'duel_1v1' ? '1v1' : 'normal')
      const effectiveEventId = effectiveGameType === 'event' && eventId ? eventId : null

      // H. Registar documento de recompensa única (Garante idempotência absoluta)
      transaction.set(rewardRef, {
        matchId,
        userId,
        gameType: effectiveGameType,
        matchType,
        ...(effectiveEventId ? { eventId: effectiveEventId } : {}),
        categorySlug,
        score,
        correctAnswers,
        totalQuestions,
        xpEarned: calculatedXp,
        coinsEarned: totalAwardedCoins,
        oldXp: currentXp,
        newTotalXp: nextTotalXp,
        oldCoins: currentCoins,
        newTotalCoins: nextTotalCoins,
        oldLevel,
        newLevel,
        oldStreak: currentStreak,
        newStreak: nextStreak,
        unlockedAchievements: newlyUnlocked,
        completedMissions,
        categoryBreakdown,
        processedAt: serverTimestamp(),
      })

      // H2. Registar Transação Canónica de XP (Rastreabilidade e Isolamento de Origem)
      const xpTxRef = doc(db, 'users', userId, 'xp_transactions', matchId)
      transaction.set(xpTxRef, {
        id: `${effectiveGameType}_${matchId}`,
        userId,
        amount: calculatedXp,
        sourceType: effectiveGameType,
        sourceId: effectiveEventId || matchType || categorySlug,
        matchId,
        createdAt: serverTimestamp(),
      })

      // I. Atualizar documento do utilizador (Operações Estritamente Atómicas para Concorrência Multi-Dispositivo)
      const userUpdatePayload: Record<string, any> = {
        uid: userId,
        xp: increment(calculatedXp),
        coins: increment(totalAwardedCoins),
        euros: increment(totalAwardedCoins),
        acordas: increment(totalAwardedCoins),
        moedas: increment(totalAwardedCoins),
        level: newLevel,
        streak: nextStreak,
        lastPlayedDate: todayStr,
        gamesPlayed: increment(1),
        questionsAnswered: increment(totalQuestions),
        correctAnswers: increment(correctAnswers),
        incorrectAnswers: increment(Math.max(0, totalQuestions - correctAnswers)),
        totalQuestions: increment(totalQuestions),
        'stats.totalGames': increment(1),
        'stats.totalQuestions': increment(totalQuestions),
        'stats.correctAnswers': increment(correctAnswers),
        'stats.incorrectAnswers': increment(Math.max(0, totalQuestions - correctAnswers)),
        'stats.totalScore': increment(score),
        'stats.totalXp': increment(calculatedXp),
        dailyMissions: {
          ...updatedDailyMissions,
          lastUpdated: serverTimestamp(),
        },
        lastPlayedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }

      // Agregação atómica de tempos de resposta válidos (filtragem estrita 0.3s a 60s)
      const validTimingAnswers = Array.isArray(answers)
        ? answers.filter(
            (a) =>
              typeof a.timeSpentSeconds === 'number' &&
              !isNaN(a.timeSpentSeconds) &&
              a.timeSpentSeconds >= 0.3 &&
              a.timeSpentSeconds <= 60 &&
              !a.isTimeout &&
              Boolean(a.selectedOption),
          )
        : []

      const batchResponseTime = validTimingAnswers.reduce((sum, a) => sum + a.timeSpentSeconds!, 0)
      const batchResponseCount = validTimingAnswers.length

      if (batchResponseCount > 0) {
        userUpdatePayload['stats.totalResponseTime'] = increment(batchResponseTime)
        userUpdatePayload['stats.validResponseTimeCount'] = increment(batchResponseCount)
      }

      userUpdatePayload.categoryStats = updatedCategoryStatsMap
      if (getCanonicalCategory(categorySlug) === 'maluco') {
        userUpdatePayload.malucoGamesPlayed = count(userData.malucoGamesPlayed ?? existingCategoryStats.maluco?.gamesPlayed) + 1
        userUpdatePayload.malucoCorrectAnswers = count(userData.malucoCorrectAnswers ?? existingCategoryStats.maluco?.correctAnswers ?? existingCategoryStats.maluco?.correct) + correctAnswers
      }

      if (newlyUnlocked.length > 0) {
        userUpdatePayload.unlockedAchievements = arrayUnion(...newlyUnlocked.map((a) => a.id))
      }

      if (matchType === 'duel_1v1') {
        if (isWinner) {
          userUpdatePayload.wins = increment(1)
          userUpdatePayload.wins1v1 = increment(1)
          userUpdatePayload['stats.duelsWon'] = increment(1)
          userUpdatePayload['multiplayer.wins'] = increment(1)
        } else if (isDraw) {
          userUpdatePayload.draws = increment(1)
          userUpdatePayload.draws1v1 = increment(1)
          userUpdatePayload['stats.duelsDrawn'] = increment(1)
          userUpdatePayload['multiplayer.draws'] = increment(1)
        } else {
          userUpdatePayload.losses = increment(1)
          userUpdatePayload.losses1v1 = increment(1)
          userUpdatePayload['stats.duelsLost'] = increment(1)
          userUpdatePayload['multiplayer.losses'] = increment(1)
        }
        userUpdatePayload['stats.totalDuels'] = increment(1)
        userUpdatePayload['multiplayer.gamesPlayed'] = increment(1)
        userUpdatePayload['multiplayer.points'] = increment(score)
        userUpdatePayload['multiplayer.xp'] = increment(calculatedXp)
      } else if (matchType === 'conquista_distrito') {
        const targetDistrict = district || userData.district || 'Portugal'
        userUpdatePayload.districtPoints = increment(calculatedXp)
        userUpdatePayload.districtGamesPlayed = increment(1)
        console.log(`[TERRITORY] DISTRICT_POINTS_CONTRIBUTED (district: ${targetDistrict}, points: +${calculatedXp})`)
      } else if (matchType === 'desafio_cidade') {
        const targetCity = city || userData.city || 'Portugal'
        userUpdatePayload.cityPoints = increment(calculatedXp)
        userUpdatePayload.cityGamesPlayed = increment(1)
        console.log(`[CITY] LOCAL_CITY_SCORE (city: ${targetCity}, points: +${calculatedXp}, NO_DISTRICT_CONTRIBUTION)`)
      }

      if (effectiveEventId) {
        userUpdatePayload[`events.${effectiveEventId}.matches`] = increment(1)
        userUpdatePayload[`events.${effectiveEventId}.points`] = increment(score)
      }

      const observedBest = Array.isArray(answers) && answers.length ? longestCorrectStreak(answers) : 0
      userUpdatePayload.bestStreak = Math.max(count(userData.bestStreak), observedBest)

      if (answeredQuestionIds.length > 0) {
        userUpdatePayload.answeredQuestionIds = arrayUnion(...answeredQuestionIds.slice(0, 50))
      }

      // Registration creates the user profile; avoid silently writing literal
      // dotted counters through set(merge) if the account is not ready yet.
      if (!userSnap.exists()) throw new Error('Perfil ainda não disponível.')
      transaction.update(userRef, userUpdatePayload)

      // J. Atualizar Perfil Público (Atómico para Concorrência Multi-Dispositivo)
      transaction.set(
        publicProfileRef,
        {
          uid: userId,
          displayName: userData.displayName || 'Jogador',
          photoURL: userData.photoURL || null,
          district: userData.district || 'Portugal',
          level: newLevel,
          xp: increment(calculatedXp),
          gamesPlayed: increment(1),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )

      // K. Registar na coleção games
      transaction.set(
        gameRef,
        {
          id: matchId,
          userId,
          gameType: effectiveGameType,
          matchType,
          ...(effectiveEventId ? { eventId: effectiveEventId } : {}),
          category: categorySlug,
          categoryName,
          score,
          correctAnswers,
          totalQuestions,
          xpEarned: calculatedXp,
          coinsEarned: totalAwardedCoins,
          newTotalXp: nextTotalXp,
          newTotalCoins: nextTotalCoins,
          newLevel,
          createdAt: serverTimestamp(),
        },
        { merge: true }
      )

      console.log(`[GAME_COMPLETE]\nuid=${userId}\nmatchId=${matchId}\nxpBefore=${currentXp}\nxpEarned=${calculatedXp}\nxpAfter=${nextTotalXp}\npersisted=true`)

      return {
        alreadyProcessed: false,
        matchId,
        xpEarned: calculatedXp,
        coinsEarned: totalAwardedCoins,
        oldXp: currentXp,
        newTotalXp: nextTotalXp,
        oldCoins: currentCoins,
        newTotalCoins: nextTotalCoins,
        oldLevel,
        newLevel,
        leveledUp,
        levelTitle: levelProg.currentLevel.title,
        oldStreak: currentStreak,
        newStreak: nextStreak,
        unlockedAchievements: newlyUnlocked,
        completedMissions,
        categoryStats: updatedCategoryStatsMap,
        dailyMissions: updatedDailyMissions,
      } as MatchRewardOutcome
    })

    clientProcessedMatches.set(matchId, outcome)

    // Sincronizar cache local e eventos imediatamente
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('user_xp', String(outcome.newTotalXp))
        localStorage.setItem('user_level', String(outcome.newLevel))
        localStorage.setItem('user_coins', String(outcome.newTotalCoins))
        localStorage.setItem('user_euros', String(outcome.newTotalCoins))
        localStorage.setItem('user_streak', String(outcome.newStreak))
        localStorage.setItem(`match_reward_${matchId}`, '1')
      } catch {}

      window.dispatchEvent(new CustomEvent('balance_updated', { detail: { coins: outcome.newTotalCoins } }))
      window.dispatchEvent(
        new CustomEvent('profile_updated', {
          detail: {
            xp: outcome.newTotalXp,
            level: outcome.newLevel,
            coins: outcome.newTotalCoins,
            euros: outcome.newTotalCoins,
            streak: outcome.newStreak,
            gamesPlayed: 1,
            correctAnswers,
            questionsAnswered: totalQuestions,
            bestStreak,
            categoryStats: outcome.categoryStats,
            dailyMissions: outcome.dailyMissions,
          },
        })
      )
    }

    console.log(`[XP] PERSIST_SUCCESS (matchId: ${matchId}, newTotalXp: ${outcome.newTotalXp}, newLevel: ${outcome.newLevel}, streak: ${outcome.newStreak})`)
    console.log(`[XP] CURRENT_TOTAL (xp: ${outcome.newTotalXp}, level: ${outcome.newLevel})`)
    console.log(`[PROFILE] XP_REFRESH (dispatched events and updated localStorage)`)

    return outcome
  } catch (err: any) {
    console.error(`[XP] PERSIST_ERROR (matchId: ${matchId}):`, err?.message || err)
    throw err
  }
}