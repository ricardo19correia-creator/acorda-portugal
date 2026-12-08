import { verifyPlayerSession } from '@/lib/exclusive-session'
import { formatPosition } from '@/lib/format-position'
import { xpProgress } from '@/lib/xp-integrity'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminFirestore, getAdminAuth } from '@/lib/firebase-admin'
import { FieldValue } from 'firebase-admin/firestore'
import {
  sortEventParticipants,
  COROA_EVENT_ID, canonicalizeEventId,
  OFFICIAL_PORTUGAL_EM_JOGO_ID,
  OFFICIAL_EVENT_CONFIG_PORTUGAL_EM_JOGO,
  OFFICIAL_PORTO_LISBOA_ID,
  OFFICIAL_EVENT_CONFIG_PORTO_LISBOA,
  type EventParticipant,
  type OfficialEventConfig,
} from '@/lib/events-service'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Não autorizado. Token de sessão obrigatório.' }, { status: 401 })
    }

    const idToken = authHeader.split('Bearer ')[1]
    const adminAuth = getAdminAuth()
    const decodedToken = await verifyPlayerSession(request, idToken).catch(() => null)

    if (!decodedToken || !decodedToken.uid) {
      return NextResponse.json({ error: 'Sessão inválida ou expirada.' }, { status: 401 })
    }

    const userId = decodedToken.uid
    const body = await request.json().catch(() => ({}))
    const targetEventId = canonicalizeEventId(body.eventId || COROA_EVENT_ID)
    if (targetEventId === COROA_EVENT_ID) return NextResponse.json({error: 'Os prémios da Coroa são atribuídos automaticamente após a validação final.'}, {status: 400})
    if (targetEventId !== OFFICIAL_PORTO_LISBOA_ID && targetEventId !== OFFICIAL_PORTUGAL_EM_JOGO_ID) return NextResponse.json({error: 'Evento desconhecido.'}, {status:404})

    const baseEvent =
      targetEventId === OFFICIAL_PORTO_LISBOA_ID
        ? OFFICIAL_EVENT_CONFIG_PORTO_LISBOA
        : OFFICIAL_EVENT_CONFIG_PORTUGAL_EM_JOGO

    const db = getAdminFirestore()
    const eventDocRef = db.collection('events').doc(targetEventId)
    const eventSnap = await eventDocRef.get().catch(() => null)

    let eventData: OfficialEventConfig = eventSnap?.exists
      ? (eventSnap.data() as OfficialEventConfig)
      : baseEvent

    // Verificar se o evento já terminou
    const now = Date.now()
    const endStr = eventData.endDate || eventData.endAt || baseEvent.endDate
    const endMs = new Date(endStr).getTime()

    if (now < endMs) {
      return NextResponse.json(
        {
          error:
            `O evento ainda está a decorrer! As recompensas ficam disponíveis imediatamente após o encerramento oficial (${endStr}).`,
        },
        { status: 400 }
      )
    }

    const awardRef = eventDocRef.collection('rewards_awarded').doc(userId)
    const claimRef = eventDocRef.collection('rewards_claimed').doc(userId)
    const userRef = db.collection('users').doc(userId)

    const existingAward = await awardRef.get()
    const existingClaim = await claimRef.get()
    if (existingAward.exists || existingClaim.exists) {
      const cData = existingAward.exists ? existingAward.data() : existingClaim.data()
      return NextResponse.json(
        {
          error: `A tua recompensa (${Number(cData?.reward || cData?.amount || 0).toLocaleString('pt-PT')} Acordas) já foi atribuída anteriormente.`,
          alreadyClaimed: true,
          claimData: cData,
        },
        { status: 400 }
      )
    }

    // Obter todos os participantes reais
    const participantsSnap = await eventDocRef.collection('participants').get()
    const list: EventParticipant[] = []
    participantsSnap.forEach((d: any) => {
      const data = d.data() || {}
      list.push({
        userId: d.id,
        displayName: data.displayName || 'Jogador',
        photoURL: data.photoURL || null,
        district: data.district || 'Portugal',
        team: data.team || null,
        eventPoints: typeof data.eventPoints === 'number' ? data.eventPoints : 0,
        countedMatches: typeof data.countedMatches === 'number' ? data.countedMatches : 0,
        totalMatches: typeof data.totalMatches === 'number' ? data.totalMatches : 0,
        dailyMatches: data.dailyMatches || {},
        bestScore: typeof data.bestScore === 'number' ? data.bestScore : 0,
        totalScore: typeof data.totalScore === 'number' ? data.totalScore : 0,
      })
    })

    const sortedRankings = sortEventParticipants(list)
    const userRankIndex = sortedRankings.findIndex((p) => p.userId === userId)

    if (userRankIndex === -1) {
      return NextResponse.json(
        { error: 'Não participaste neste evento.' },
        { status: 400 }
      )
    }

    const position = userRankIndex + 1
    const userParticipant = sortedRankings[userRankIndex]
    const userMatches = userParticipant?.countedMatches || userParticipant?.totalMatches || 0
    const userTeam = userParticipant?.team || null

    // Determinar se o participante é o Campeão da sua Equipa (Top 1 da fação Porto ou Lisboa)
    const portoLeader = sortedRankings.find((p) => p.team === 'porto')
    const lisboaLeader = sortedRankings.find((p) => p.team === 'lisboa')
    const isPortoLeader = Boolean(portoLeader && portoLeader.userId === userId && (portoLeader.eventPoints || 0) > 0)
    const isLisboaLeader = Boolean(lisboaLeader && lisboaLeader.userId === userId && (lisboaLeader.eventPoints || 0) > 0)

    // Determinação de recompensa oficial (Top 3 ou Desafiante de Participação ou Campeão de Equipa)
    let matchedReward = (eventData.rewards || OFFICIAL_EVENT_CONFIG_PORTUGAL_EM_JOGO.rewards).find(
      (r) => r.position === position
    )

    // Se for o Grande Duelo e o utilizador tiver completado pelo menos 5 partidas, qualifica-se para prémio de participação
    if (!matchedReward && targetEventId === OFFICIAL_PORTO_LISBOA_ID && userMatches >= 5) {
      matchedReward = {
        position,
        title: 'Desafiante do Grande Duelo',
        acordas: 500,
        medal: '⚔️',
        label: '500 Acordas + Título + Badge',
      }
    }

    // Se o utilizador for Campeão da sua Equipa mas não tiver alcançado prémio do Top 3
    if (!matchedReward && targetEventId === OFFICIAL_PORTO_LISBOA_ID && (isPortoLeader || isLisboaLeader)) {
      matchedReward = {
        position,
        title: isPortoLeader ? 'Campeão da Equipa Porto' : 'Campeão da Equipa Lisboa',
        acordas: 3000,
        medal: '🏆',
        label: isPortoLeader ? 'Troféu + Título de Campeão da Equipa Porto + 3.000 Acordas' : 'Troféu + Título de Campeão da Equipa Lisboa + 3.000 Acordas',
      }
    }

    if (!matchedReward) {
      return NextResponse.json(
        {
          error: `Terminaste em ${formatPosition(position)} lugar (${userMatches} partidas). As recompensas do Grande Duelo são exclusivas para o Top 3 nacional, líderes de equipa ou desafiantes com pelo menos 5 partidas concluídas.`,
          position,
        },
        { status: 400 }
      )
    }

    let rewardAmount = matchedReward.acordas

    // Determinar Título, Badge, Troféu e XP exclusivos para o Grande Duelo
    let titleId: string | null = null
    let titleName: string | null = null
    let badgeId: string | null = null
    let trophyId: string | null = null
    let trophyName: string | null = null
    let xpAmount = 0

    if (targetEventId === OFFICIAL_PORTO_LISBOA_ID) {
      if (position === 1) {
        titleId = 'title_rei_da_rivalidade'
        titleName = 'REI DA RIVALIDADE'
        badgeId = 'badge_rei_da_rivalidade'
        trophyId = 'trophy_supremo_porto_lisboa_2026'
        trophyName = 'TROFÉU SUPREMO — PORTO × LISBOA 2026'
        rewardAmount = 50000
        xpAmount = 10000
      } else if (position === 2) {
        titleId = 'title_senhor_da_rivalidade'
        titleName = 'SENHOR DA RIVALIDADE'
        badgeId = 'badge_senhor_da_rivalidade'
        trophyId = 'medalha_prata_porto_lisboa_2026'
        trophyName = 'MEDALHA DE PRATA — PORTO × LISBOA 2026'
        rewardAmount = 30000
        xpAmount = 6000
      } else if (position === 3) {
        titleId = 'title_guerreiro_da_rivalidade'
        titleName = 'GUERREIRO DA RIVALIDADE'
        badgeId = 'badge_guerreiro_da_rivalidade'
        trophyId = 'medalha_bronze_porto_lisboa_2026'
        trophyName = 'MEDALHA DE BRONZE — PORTO × LISBOA 2026'
        rewardAmount = 20000
        xpAmount = 4000
      } else if (isPortoLeader) {
        titleId = 'title_campeao_equipa_porto'
        titleName = 'Campeão da Equipa Porto'
        badgeId = 'badge_campeao_equipa_porto'
        trophyId = 'trophy_campeao_equipa_porto'
        trophyName = 'Troféu de Campeão da Equipa Porto'
        rewardAmount = 3000
        xpAmount = 2000
      } else if (isLisboaLeader) {
        titleId = 'title_campeao_equipa_lisboa'
        titleName = 'Campeão da Equipa Lisboa'
        badgeId = 'badge_campeao_equipa_lisboa'
        trophyId = 'trophy_campeao_equipa_lisboa'
        trophyName = 'Troféu de Campeão da Equipa Lisboa'
        rewardAmount = 3000
        xpAmount = 2000
      } else if (userMatches >= 5) {
        titleId = 'title_desafiante_grande_duelo'
        titleName = 'Desafiante do Grande Duelo'
        badgeId = 'badge_desafiante_grande_duelo'
        trophyName = 'Medalha de Participação'
        rewardAmount = 500
        xpAmount = 500
      }
    }

    const historicalConquest = {
      eventId: targetEventId,
      eventName: 'PORTO × LISBOA 2026',
      eventYear: 2026,
      placement: position,
      team: userTeam || 'porto',
      rewardName: trophyName || (matchedReward as any)?.trophyName || matchedReward.title,
      title: titleName,
      acordas: rewardAmount,
      conqueredAt: new Date().toISOString(),
    }

    await db.runTransaction(async (transaction: any) => {
      const checkA = await transaction.get(awardRef)
      const checkC = await transaction.get(claimRef)
      if (checkA.exists || checkC.exists) {
        throw new Error('Recompensa já atribuída a este participante.')
      }

      const uSnap = await transaction.get(userRef)
      if (!uSnap.exists) {
        throw new Error('Registo de utilizador não encontrado no sistema.')
      }

      const userUpdate: any = {
        coins: FieldValue.increment(rewardAmount),
        euros: FieldValue.increment(rewardAmount),
        [`event_rewards.${targetEventId}`]: {
          position,
          amount: rewardAmount,
          xp: xpAmount,
          title: titleName,
          badge: badgeId,
          trophy: trophyId,
          trophyName,
          team: userTeam,
          claimedAt: FieldValue.serverTimestamp(),
          status: 'awarded',
        },
        [`events.${targetEventId}`]: {
          completed: true,
          position,
          badge: badgeId,
          title: titleName,
          trophy: trophyId,
          trophyName,
          team: userTeam,
          claimedAt: FieldValue.serverTimestamp(),
        },
        historical_conquests: FieldValue.arrayUnion(historicalConquest),
        updatedAt: FieldValue.serverTimestamp(),
      }

      if (xpAmount > 0) {
        const progress = xpProgress(uSnap.data(), xpAmount)
        Object.assign(userUpdate, progress, {'stats.totalXp': progress.xp})
        transaction.set(db.collection('publicProfiles').doc(userId), {uid: userId, ...progress, updatedAt: FieldValue.serverTimestamp()}, {merge: true})
        transaction.set(userRef.collection('xp_transactions').doc(`event_prize_${targetEventId}`), {userId: userId, amount: xpAmount, sourceType: 'event_prize', sourceId: targetEventId, createdAt: FieldValue.serverTimestamp()}, {merge: true})
      }

      if (titleId) {
        userUpdate['inventory.titles'] = FieldValue.arrayUnion(titleId)
      }

      if (badgeId) {
        userUpdate.badges = FieldValue.arrayUnion(badgeId)
      }

      if (trophyId) {
        userUpdate.trophies = FieldValue.arrayUnion(trophyId)
      }

      transaction.update(userRef, userUpdate)

      const txRef = userRef.collection('transactions').doc()
      transaction.set(txRef, {
        id: txRef.id,
        userId,
        type: 'event_reward',
        amount: rewardAmount,
        xp: xpAmount,
        title: titleName,
        badge: badgeId,
        trophy: trophyId,
        reason: `Recompensa Oficial de Evento: ${matchedReward.title} no ${eventData.name || 'Grande Duelo: Porto × Lisboa'}`,
        eventId: targetEventId,
        placement: position,
        createdAt: FieldValue.serverTimestamp(),
      })

      const awardPayload = {
        eventId: targetEventId,
        userId,
        placement: position,
        reward: rewardAmount,
        xp: xpAmount,
        title: titleName,
        badge: badgeId,
        trophy: trophyId,
        awardedAt: FieldValue.serverTimestamp(),
        status: 'awarded',
      }

      transaction.set(awardRef, awardPayload)
      transaction.set(claimRef, awardPayload)
    })

    const titleMsg = titleName ? ` + Título «${titleName}»` : ''
    const xpMsg = xpAmount > 0 ? ` + ${xpAmount.toLocaleString('pt-PT')} XP` : ''

    return NextResponse.json({
      success: true,
      position,
      rewardAmount,
      xpAmount,
      title: titleName,
      badge: badgeId,
      trophy: trophyId,
      medal: matchedReward.medal,
      message: `Parabéns! ${rewardAmount.toLocaleString('pt-PT')} Acordas${titleMsg}${xpMsg} creditadas com sucesso no teu perfil e inventário.`,
    })
  } catch (error: any) {
    console.error('[API /api/events/claim-reward ERROR]:', error)
    return NextResponse.json(
      { error: error?.message || 'Erro ao resgatar recompensa do evento.' },
      { status: 500 }
    )
  }
}
