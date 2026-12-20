import { matchStartBlock } from '@/lib/admin-game-settings'
import type { QueryDocumentSnapshot, Transaction, Firestore } from 'firebase-admin/firestore'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminFirestore, getAdminAuth } from '@/lib/firebase-admin'
import { FieldValue } from 'firebase-admin/firestore'
import { selectFreshQuestions } from '@/lib/question-system/fresh-selection'
import { QuestionRegistry } from '@/lib/question-system/registry'
import type { Question } from '@/src/types/quiz'
import {
  COROA_EVENT_ID, COROA_EVENT, COROA_GRACE_MS,
  getEventStatus,
  OFFICIAL_PORTUGAL_EM_JOGO_ID,
  OFFICIAL_EVENT_CONFIG_PORTUGAL_EM_JOGO,
  OFFICIAL_PORTO_LISBOA_ID,
  OFFICIAL_EVENT_CONFIG_PORTO_LISBOA,
  canonicalizeEventId,
  getLisbonDateString,
  type OfficialEventConfig,
} from '@/lib/events-service'
import { PORTO_LISBOA_QUESTIONS } from '@/lib/data/porto-lisboa-questions'

export const dynamic = 'force-dynamic'

/**
 * Categorias elegíveis para o evento "PORTUGAL EM JOGO":
 * História de Portugal, Geografia, Cultura, Tradições, Sociedade,
 * Atualidade, Desporto, Futebol Português, Curiosidades, Personalidades,
 * Património e Desafio Nacional.
 * EXCLUI terminantemente qualquer Modo Maluco / Perguntas Idiotas.
 */
const ELIGIBLE_THEME_SLUGS = new Set([
  'portugal',
  'historia',
  'geografia',
  'cultura',
  'personalidades',
  'desporto',
  'futebol-portugues',
  'atualidade',
  'portugal-politico',
  'empresas-portuguesas',
  'gastronomia',
  'ciencia-tecnologia',
  'cinema-tv',
  'musica',
  'desafio-nacional',
])

function isEligibleEventQuestion(q: Question): boolean {
  if (!q || !q.id || !q.question) return false
  const catLower = (q.category || '').toLowerCase().trim()
  const qIdLower = String(q.id).toLowerCase()

  // Bloqueio absoluto de modo maluco / perguntas idiotas
  if (
    catLower.includes('maluco') ||
    catLower.includes('idiota') ||
    qIdLower.startsWith('mm_')
  ) {
    return false
  }

  // Verifica se a categoria é elegível
  if (ELIGIBLE_THEME_SLUGS.has(catLower)) return true
  if (catLower === 'desafio nacional' || catLower === 'geral') return true

  // Se for uma pergunta do Desafio Nacional
  if (qIdLower.startsWith('dn_') || qIdLower.startsWith('q_dn_')) return true

  return false
}

/**
 * Algoritmo Fisher-Yates seguro
 */
function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    if (typeof body?.eventId === 'string' && canonicalizeEventId(body.eventId) === COROA_EVENT_ID) {
      return NextResponse.json({error:'Este evento foi arquivado.'}, {status:410})
    }
    const blocked=await matchStartBlock(false)
    if(blocked)return NextResponse.json({error:blocked},{status:503})
    const authHeader = request.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Não autorizado. Token de sessão obrigatório.' },
        { status: 401 }
      )
    }

    const idToken = authHeader.split('Bearer ')[1]
    const adminAuth = getAdminAuth()
    const decodedToken = await verifyPlayerSession(request, idToken).catch(() => null)

    if (!decodedToken || !decodedToken.uid) {
      return NextResponse.json(
        { error: 'Sessão inválida ou expirada.' },
        { status: 401 }
      )
    }

    const userId = decodedToken.uid
    const {
      eventId: requestedEventId,
      eventSlug = 'coroa-de-portugal',
      matchId,
      gameType,
    } = body

    if (!matchId || typeof matchId !== 'string' || matchId.includes('/') || matchId.length > 200) {
      return NextResponse.json({ error: 'matchId obrigatório.' }, { status: 400 })
    }

    if (!requestedEventId || typeof requestedEventId !== 'string') {
      return NextResponse.json(
        { error: 'eventId obrigatório para inicializar partida de evento.' },
        { status: 400 }
      )
    }

    if (gameType && gameType !== 'event') {
      return NextResponse.json(
        { error: 'Apenas partidas com gameType === "event" podem ser inicializadas no evento.' },
        { status: 400 }
      )
    }

    const db: Firestore = getAdminFirestore()
    const targetEventId = canonicalizeEventId(requestedEventId)

    if (targetEventId !== COROA_EVENT_ID || gameType !== 'event') {
      return NextResponse.json({ error: 'Este evento já não está disponível.' }, { status: 410 })
    }
    const isPortoLisboa = false
    const baseEventConfig = COROA_EVENT

    // 1. Obter e validar o evento oficial no Firestore
    const eventDocRef = db.collection('events').doc(targetEventId)
    const eventSnap = await eventDocRef.get()
    if (!eventSnap.exists) {
      try { await eventDocRef.create({...baseEventConfig, createdAt: FieldValue.serverTimestamp()}) } catch (error: any) { if (error?.code !== 6) throw error }
    }

    let eventConfig: OfficialEventConfig = baseEventConfig
    if (eventSnap && eventSnap.exists) {
      eventConfig = {
        ...baseEventConfig,
        ...(eventSnap.data() as OfficialEventConfig),
      }
    }

    // 2. Validação Temporal e Estado do Evento (Europe/Lisbon)
    const nowMs = Date.now()
    const startStr = eventConfig.startDate || eventConfig.startAt || baseEventConfig.startDate
    const endStr = eventConfig.endDate || eventConfig.endAt || baseEventConfig.endDate
    const startMs = new Date(startStr).getTime()
    const endMs = new Date(endStr).getTime()

    if(eventConfig.registrationPaused===true)return NextResponse.json({error:'As novas participações estão temporariamente suspensas.'},{status:403})
    if (nowMs < startMs) {
      return NextResponse.json(
        {
          error: `O evento ainda não iniciou. Início previsto: ${startStr}.`,
          status: 'upcoming',
        },
        { status: 403 }
      )
    }

    const isClosedOrClosing =
      eventConfig.status === 'closing' ||
      eventConfig.status === 'processing' ||
      eventConfig.status === 'ended' ||
      eventConfig.status === 'error_pending' ||
      eventConfig.active === false || eventConfig.enabled === false || eventConfig.published === false ||
      eventConfig.rewardsDistributed === true ||
      nowMs >= endMs

    if (isClosedOrClosing) {
      return NextResponse.json(
        {
          error: `O evento está encerrado ou em processo de encerramento oficial (${endStr}). Não é permitido iniciar novas partidas.`,
          status: 'ended',
          eventEnded: true,
        },
        { status: 403 }
      )
    }

    // 2.1 Validação de Equipa Obrigatória para o Grande Duelo (Porto vs Lisboa)
    let userTeam: string | null = null
    if (isPortoLisboa) {
      const participantDoc = await eventDocRef.collection('participants').doc(userId).get().catch(() => null)
      if (participantDoc && participantDoc.exists) {
        userTeam = participantDoc.data()?.team || null
      }
      if (!userTeam) {
        const userDoc = await db.collection('users').doc(userId).get().catch(() => null)
        if (userDoc && userDoc.exists) {
          userTeam = userDoc.data()?.events?.[targetEventId]?.team || null
        }
      }

      if (!userTeam) {
        return NextResponse.json(
          {
            error: 'Precisas de escolher o teu lado (Porto 🔵 ou Lisboa 🔴) antes de entrar na primeira partida do Grande Duelo.',
            code: 'TEAM_REQUIRED',
            requireTeamSelection: true,
          },
          { status: 400 }
        )
      }
    }

    // 3. Verificar se a partida já existe na subcoleção matches do evento (idempotência de início)
    const matchDocRef = eventDocRef.collection('matches').doc(matchId)
    const existingMatchSnap = await matchDocRef.get()

    const registry = QuestionRegistry.getInstance()

    if (existingMatchSnap && existingMatchSnap.exists) {
      const matchData = existingMatchSnap.data() || {}
      if (matchData.userId !== userId) {
        return NextResponse.json(
          { error: 'Esta partida não pertence à conta autenticada.' },
          { status: 403 }
        )
      }

      if (matchData.status !== 'in_progress' || nowMs - Number(matchData.startedAtMs || 0) > COROA_GRACE_MS) {
        return NextResponse.json({error: 'Esta tentativa já terminou ou expirou.'}, {status: 409})
      }
      // Se já existia, recuperar as perguntas guardadas
      const savedQIds: string[] = Array.isArray(matchData.questionIds) ? matchData.questionIds : []
      const restoredQuestions: Question[] = []
      for (const qid of savedQIds) {
        const found = registry.getQuestionById(qid)
        if (found) restoredQuestions.push(found)
      }

      if (restoredQuestions.length >= 10) {
        return NextResponse.json({
          success: true,
          matchId,
          eventId: targetEventId,
          eventSlug,
          isResumed: true,
          questions: restoredQuestions,
        })
      }
    }

    // 4. Carregar Histórico Anti-Repetição Global do Jogador
    const answeredIdsSet = new Set<string>()

    try {
      // 4.1 Documento raiz do histórico do utilizador
      const historyRootRef = db.collection('userQuestionHistory').doc(userId)
      const [historyRootSnap, userSnap] = await Promise.all([
        historyRootRef.get(),
        db.collection('users').doc(userId).get(),
      ])

      if (historyRootSnap && historyRootSnap.exists) {
        const data = historyRootSnap.data() || {}
        const recent = [...(Array.isArray(data.recentOrder)?data.recentOrder:[]),...(Array.isArray(data.recentQuestionIds)?data.recentQuestionIds:[])]
        recent.forEach((id: any) => answeredIdsSet.add(String(id)))
      }

      if (userSnap && userSnap.exists) {
        const uData = userSnap.data() || {}
        const answered = Array.isArray(uData.answeredQuestionIds) ? uData.answeredQuestionIds : []
        answered.forEach((id: any) => answeredIdsSet.add(String(id)))
      }

      // 4.2 Chunks particionados de histórico
      const chunksSnap = await historyRootRef.collection('chunks').get()
      if (chunksSnap && !chunksSnap.empty) {
        chunksSnap.forEach((chunkDoc: QueryDocumentSnapshot) => {
          const cData = chunkDoc.data() || {}
          for(const id of [...(Array.isArray(cData.ids)?cData.ids:[]),...(Array.isArray(cData.questionIds)?cData.questionIds:[])])answeredIdsSet.add(String(id))
        })
      }
    } catch (histErr) {
      return NextResponse.json({error:'Não foi possível verificar o histórico de perguntas.'},{status:503})
    }

    // 5. Filtrar perguntas elegíveis
    let eligiblePool: Question[] = []
    if (isPortoLisboa) {
      const plQuestions = registry.getPortoLisboaQuestions()
      eligiblePool = plQuestions && plQuestions.length > 0 ? plQuestions : PORTO_LISBOA_QUESTIONS
    } else {
      const allQuestions = registry.getAllQuestions()
      eligiblePool = allQuestions.filter(isEligibleEventQuestion)
    }

    const finalQuestions=selectFreshQuestions(eligiblePool,10,answeredIdsSet,true)
    const finalQuestionIds = finalQuestions.map((q) => String(q.id))

    if (finalQuestions.length !== 10 || new Set(finalQuestionIds).size !== 10) {
      return NextResponse.json({error: 'Perguntas temporariamente indisponíveis.'}, {status: 503})
    }
    const lisbonDateStr = getLisbonDateString()
    const attemptsRef = eventDocRef.collection('attempts').doc(userId)
    const reservation = await db.runTransaction(async (tx: Transaction) => {
      const playerRef=db.collection("users").doc(userId)
      const [live, existing, attempts,player] = await Promise.all([tx.get(eventDocRef), tx.get(matchDocRef), tx.get(attemptsRef),tx.get(playerRef)])
      const usedIds=new Set(player.data()?.answeredQuestionIds||[])
      if(finalQuestionIds.some(id=>usedIds.has(id)))return {error:"As perguntas acabaram de ser reservadas noutra partida. Tenta novamente.",status:409}
      if(!player.exists)return {error:"Perfil indisponível.",status:403}
      if (existing.exists) return { error: 'Tentativa já reservada. Volta a tentar.', status: 409 }
      const config = {...COROA_EVENT, ...live.data()} as OfficialEventConfig
      if (getEventStatus(config) !== 'active' || config.published === false || config.enabled === false || config.registrationPaused===true) return {error: 'O evento não está ativo.', status: 403}
      const days = attempts.data()?.days || {}
      const used = Number(days[lisbonDateStr] || 0)
      if (used >= config.rules.maxDailyMatches) return {error: 'Já utilizaste as cinco tentativas de hoje. Volta amanhã!', status: 429}
      tx.set(attemptsRef, {days: {...days, [lisbonDateStr]: used + 1}}, {merge: true})
      tx.update(playerRef,{answeredQuestionIds:FieldValue.arrayUnion(...finalQuestionIds),lastMatchStartedAt:FieldValue.serverTimestamp()})
      tx.create(matchDocRef, {
        matchId, id: matchId, gameType: 'event', eventId: targetEventId, eventSlug: 'coroa-de-portugal', userId,
        team: null, status: 'in_progress', questionIds: finalQuestionIds, date: lisbonDateStr,
        startedAtMs: Date.now(), createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
      })
      return {error: null, status: 200}
    })
    if (reservation.error) return NextResponse.json({error: reservation.error}, {status: reservation.status})

    return NextResponse.json({
      success: true,
      matchId,
      eventId: targetEventId,
      eventSlug,
      team: userTeam || null,
      isResumed: false,
      questions: finalQuestions,
    })
  } catch (error: any) {
    console.error('[API /api/events/match/init ERROR]:', error)
    return NextResponse.json(
      { error: error?.message || 'Erro interno ao inicializar partida do evento.' },
      { status: 500 }
    )
  }
}
