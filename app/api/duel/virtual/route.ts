import type { Firestore, Transaction } from 'firebase-admin/firestore'
import { NextResponse } from 'next/server'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { isSyntheticPlayer } from '@/lib/synthetic-player'

export async function POST(request: Request) {
  const headers = { 'Cache-Control': 'no-store' }
  try {
    const { action, duelId } = await request.json()
    // Keep already-open clients compatible, but never start a virtual duel.
    if (action === 'join') return NextResponse.json({ matched: false }, { headers })
    if (action !== 'tick' || typeof duelId !== 'string' || !/^duel_[a-zA-Z0-9-]{8,100}$/.test(duelId))
      return NextResponse.json({ error: 'Pedido inválido.' }, { status: 400, headers })

    const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1]
    const session = token ? await verifyPlayerSession(request, token).catch(() => null) : null
    if (!session) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401, headers })

    // Retire only already-open legacy matches against a bot. No winner or rewards.
    const db: Firestore = getAdminFirestore()
    const ref = db.collection('duels').doc(duelId)
    await db.runTransaction(async (tx: Transaction) => {
      const match = (await tx.get(ref)).data()
      if (match?.playerA?.uid !== session.uid || !match.playerB ||
          !isSyntheticPlayer(match.playerB.uid, match.playerB) ||
          !['playing', 'matched'].includes(match.status)) return
      tx.update(ref, { status: 'cancelled', terminationReason: 'O modo livre aceita apenas jogadores reais.' })
    })
    return NextResponse.json({ ok: true, finished: true }, { headers })
  } catch {
    return NextResponse.json({ error: 'Não foi possível fechar este duelo.' }, { status: 400, headers })
  }
}
