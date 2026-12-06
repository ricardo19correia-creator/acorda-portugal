import type { Firestore, Transaction } from 'firebase-admin/firestore'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminAuth, getAdminFirestore } from '@/lib/firebase-admin'
import { FieldValue } from 'firebase-admin/firestore'
import { xpProgress } from '@/lib/xp-integrity'

export const dynamic = 'force-dynamic'
export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
    const user = token ? await verifyPlayerSession(request, token).catch(()=>null) : null
    if (!user?.uid) return NextResponse.json({error:'Sessão inválida.'},{status:401})
    const db: Firestore = getAdminFirestore()
    const source = db.collection('users').doc(user.uid)
    const mirror = db.collection('publicProfiles').doc(user.uid)
    const progress = await db.runTransaction(async (tx: Transaction) => {
      const [u,p] = await Promise.all([tx.get(source),tx.get(mirror)])
      if (!u.exists) return null
      const data = u.data() || {}
      const progress = xpProgress(data)
      if (data.xp !== progress.xp || data.level !== progress.level || data.stats?.totalXp !== progress.xp) {
        tx.update(source,{...progress,'stats.totalXp':progress.xp,updatedAt:FieldValue.serverTimestamp()})
      }
      if (!p.exists || p.get('xp') !== progress.xp || p.get('level') !== progress.level) {
        tx.set(mirror,{uid:user.uid,...progress,displayName:data.displayName||data.name||'Jogador',district:data.district||'Portugal',updatedAt:FieldValue.serverTimestamp()},{merge:true})
      }
      return progress
    })
    return progress ? NextResponse.json({success:true,...progress}) : NextResponse.json({error:'Perfil ainda não disponível.'},{status:409})
  } catch {
    return NextResponse.json({error:'Sincronização indisponível.'},{status:503})
  }
}
