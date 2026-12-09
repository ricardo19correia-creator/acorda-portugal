import { NextResponse } from 'next/server'
import { verifyAdminRequest } from '@/lib/admin-auth'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { FieldValue, type Transaction, type Firestore } from 'firebase-admin/firestore'

export const dynamic = 'force-dynamic'
const json = (body: any, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store, max-age=0', 'Vary': 'Authorization' } })

export async function GET(req: Request) {
  const authResult = await verifyAdminRequest(req)
  if (!authResult.authorized) {
    return json({ error: authResult.error }, authResult.status)
  }

  try {
    const db: Firestore = getAdminFirestore()

    // 1. Duelos ativos (playing, waiting, matched)
    const duelsSnap = await db
      .collection('duels')
      .where('status', 'in', ['waiting', 'matched', 'playing'])
      .limit(50)
      .get()

    const activeDuels = duelsSnap.docs.map((d: any) => {
      const room = d.data()
      const player = (p: any) => p ? {
        uid: p.uid, displayName: p.displayName, district: p.district, score: p.score,
        currentQuestionIndex: p.currentQuestionIndex, questionDeadline: p.questionDeadline,
        finished: p.finished, answers: Array.isArray(p.answers) ? p.answers.map((a: any) => ({
          questionIndex: a.questionIndex, selectedOption: a.selectedOption, status: a.status,
        })) : [],
      } : null
      return { id: d.id, code: room.code, status: room.status, arenaName: room.arenaName,
        roundIndex: room.roundIndex, playerA: player(room.playerA || room.player1),
        playerB: player(room.playerB || room.player2),
        questions: Array.isArray(room.questions) ? room.questions.map((q: any) => ({
          question: q.question, category: q.category, options: q.options,
        })) : [],
      }
    })

    // 2. Fila de Matchmaking ativa
    const queueSnap = await db.collection('duelQueue').limit(30).get().catch(() => ({ docs: [] }))
    const queueTickets = queueSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }))

    // 3. Histórico recente de jogos terminados
    const finishedSnap = await db.collection('games').orderBy('createdAt', 'desc').limit(20).get().catch(() => ({ docs: [] }))
    const recentFinishedGames = finishedSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }))

    return json({
      success: true,
      activeDuels,
      queueTickets,
      recentFinishedGames,
      summary: {
        activeCount: activeDuels.length,
        queueCount: queueTickets.length,
        finishedCount: recentFinishedGames.length,
      },
    })
  } catch (error: any) {
    console.error('[API ADMIN DUELS GET ERROR]', error)
    return json({ error: 'Erro ao consultar multiplayer.' }, 500)
  }
}

export async function POST(req: Request) {
  const authResult = await verifyAdminRequest(req)
  if (!authResult.authorized || !authResult.adminUser) {
    return json({ error: authResult.error }, authResult.status)
  }

  try {
    const body = await req.json().catch(() => ({}))
    const { action, duelId, reason } = body

    const db: Firestore = getAdminFirestore()

    if (action === 'terminate_duel' && typeof duelId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(duelId)) {
      const duelRef = db.collection('duels').doc(duelId)
      const safeReason = typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 300) : 'Terminado pelo Administrador no Centro de Controlo.'
      const result = await db.runTransaction(async (tx: Transaction) => {
        const snap = await tx.get(duelRef)
        if (!snap.exists) return 404
        if (!['waiting', 'matched', 'playing'].includes(snap.data()?.status)) return 409
        const audit = db.collection('adminAuditLogs').doc()
        tx.update(duelRef, { status: 'cancelled', terminatedByAdmin: true, terminationReason: safeReason, updatedAt: FieldValue.serverTimestamp() })
        tx.create(audit, { id: audit.id, timestamp: new Date().toISOString(), adminUid: authResult.adminUser!.uid, adminEmail: authResult.adminUser!.email, action: 'DUEL_FORCE_TERMINATE', entity: 'DUEL', entityId: duelId, details: safeReason, status: 'SUCCESS' })
        return 200
      })
      if (result !== 200) return json({ error: result === 404 ? 'Duelo não encontrado.' : 'A partida já terminou.' }, result)

      return json({ success: true, message: `Duelo ${duelId} cancelado com sucesso.` })
    }

    return json({ error: 'Ação ou identificador inválido.' }, 400)
  } catch (error: any) {
    console.error('[API ADMIN DUELS POST ERROR]', error)
    return json({ error: 'Erro ao processar ação de duelo.' }, 500)
  }
}
