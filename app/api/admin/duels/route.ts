import { isSyntheticPlayer } from '@/lib/synthetic-player'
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

    const activeDuels = duelsSnap.docs.filter(d => {
      const room = d.data()
      return ![room.playerA || room.player1, room.playerB || room.player2].some(p => p && isSyntheticPlayer(p.uid, p))
    }).map((d: any) => {
      const room = d.data()
      const player = (p: any) => p ? {
        uid: p.uid, displayName: p.displayName, district: p.district, score: p.score, isNpc: p.isNpc === true,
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

    // The ranked and private 1v1 modes use the server-authoritative competition store.
    const competitionSnap = await db.collection('competitionMatches').where('state', 'in', ['waiting', 'playing', 'reveal']).limit(50).get()
    for (const doc of competitionSnap.docs) {
      const room = doc.data()
      const players = Array.isArray(room.players) ? room.players : []
      const now = Date.now()
      if (room.state === 'waiting' && now - Number(room.createdAt || 0) > 15 * 60_000) continue
      if (room.state !== 'waiting' && players.every((p: any) => now - Number(p.heartbeat || 0) > 45_000)) continue
      const round = Number.isInteger(room.round) ? room.round : 0
      const mapPlayer = (p: any) => p ? {
        uid: p.uid, displayName: p.name, district: p.district, isNpc: false,
        score: (p.answers || []).filter((x: any) => x.correct).length,
        currentQuestionIndex: round, questionDeadline: room.deadline,
        finished: false, answers: (p.answers || []).map((x: any, i: number) => ({
          questionIndex: i, selectedOption: Number.isInteger(x.choice) && x.choice >= 0 ? 'ABCD'[x.choice] : '—',
          status: x.correct ? 'CORRECT' : 'WRONG',
        })),
      } : null
      activeDuels.push({ id: 'competition_' + doc.id, code: doc.id, status: room.state,
        arenaName: room.kind === 'ranked' ? 'Liga Portuguesa' : 'Duelo privado', roundIndex: round,
        playerA: mapPlayer(players[0]), playerB: mapPlayer(players[1]),
        questions: (Array.isArray(room.questions) ? room.questions : []).map((q: any, i: number) => i <= round ? {
          question: q.question, category: q.category,
          options: (q.options || []).map((text: string, j: number) => ({ key: 'ABCD'[j], text })),
        } : { question: '', category: '', options: [] }),
      })
    }

    // 2. Fila de Matchmaking ativa
    const queueSnap = await db.collection('duelQueue').limit(30).get().catch(() => ({ docs: [] }))
    const queueTickets = queueSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }))

    const competitionQueue = await db.collection('competitionTickets').where('state','==','search').limit(50).get()
    for (const ticket of competitionQueue.docs) {
      const d = ticket.data()
      if (Date.now() - Number(d.heartbeat || 0) <= 15_000) queueTickets.push({id:'competition_'+ticket.id,uid:ticket.id,userId:ticket.id,rating:d.rating,status:'search',joinedAt:d.joined,source:'Liga Portuguesa'})
    }

    const royaleSnap = await db.collection('competitionDays').doc('royale-v1').collection('rooms').where('state','in',['waiting','playing','reveal']).limit(50).get()
    const royaleRooms = royaleSnap.docs.flatMap(doc => {
      const room=doc.data()
      if(room.state==='waiting'&&Date.now()>Number(room.expiresAt||0)+60_000)return []
      if(room.state!=='waiting'&&Date.now()>Number(room.deadline||0)+5*60_000)return []
      const round=Number.isInteger(room.round)?room.round:0
      const q=room.questions?.[round]
      return [{id:doc.id,mode:room.mode,capacity:room.capacity,state:room.state,round,deadline:room.deadline,startAt:room.startAt,
        question:q&&room.state!=='waiting'?{question:q.question,options:q.options,category:q.category}:null,
        players:(room.players||[]).map((p:any)=>({uid:p.uid,name:p.name,district:p.district,status:p.status,score:(p.answers||[]).filter((a:any)=>a.correct).length,answered:(p.answers||[]).some((a:any)=>a.round===round)}))}]
    })

    // 3. Histórico recente de jogos terminados
    const finishedSnap = await db.collection('games').orderBy('createdAt', 'desc').limit(20).get().catch(() => ({ docs: [] }))
    const recentFinishedGames = finishedSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }))

    return json({
      success: true,
      activeDuels,
      queueTickets,
      royaleRooms,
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

    if(action==='terminate_royale'&&typeof duelId==='string'&&/^(?:royale_[a-f0-9]{24}|weekly_\d{4}-\d{2}-\d{2})$/.test(duelId)){
      const ref=db.collection('competitionDays').doc('royale-v1').collection('rooms').doc(duelId)
      const safeReason=typeof reason==='string'&&reason.trim()?reason.trim().slice(0,300):'Competição cancelada pela administração.'
      const result=await db.runTransaction(async tx=>{
        const snap=await tx.get(ref)
        if(!snap.exists)return 404
        if(!['waiting','playing','reveal'].includes(snap.data()?.state))return 409
        const audit=db.collection('adminAuditLogs').doc()
        tx.update(ref,{state:'cancelled',reason:safeReason,winner:null,terminatedByAdmin:true})
        tx.create(audit,{id:audit.id,timestamp:new Date().toISOString(),adminUid:authResult.adminUser!.uid,adminEmail:authResult.adminUser!.email,action:'ROYALE_FORCE_TERMINATE',entity:'ROYALE',entityId:duelId,details:safeReason,status:'SUCCESS'})
        return 200
      })
      return result===200?json({success:true,message:'Arena cancelada.'}):json({error:result===404?'Arena não encontrada.':'A arena já terminou.'},result)
    }

    if (action === 'terminate_duel' && typeof duelId === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(duelId)) {
      const competitive = duelId.startsWith('competition_')
      const actualId = competitive ? duelId.slice('competition_'.length) : duelId
      if (competitive && !/^[A-Z0-9]{12}$/.test(actualId)) return json({error:'Identificador inválido.'},400)
      const duelRef = db.collection(competitive ? 'competitionMatches' : 'duels').doc(actualId)
      const safeReason = typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 300) : 'Terminado pelo Administrador no Centro de Controlo.'
      const result = await db.runTransaction(async (tx: Transaction) => {
        const snap = await tx.get(duelRef)
        if (!snap.exists) return 404
        if (competitive ? !['waiting','playing','reveal'].includes(snap.data()?.state) : !['waiting','matched','playing'].includes(snap.data()?.status)) return 409
        const audit = db.collection('adminAuditLogs').doc()
        if (competitive) tx.update(duelRef, {state:'cancelled',reason:safeReason,winner:null,settled:true,terminatedByAdmin:true})
        else tx.update(duelRef, { status: 'cancelled', terminatedByAdmin: true, terminationReason: safeReason, updatedAt: FieldValue.serverTimestamp() })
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
