import type { Firestore, Transaction } from 'firebase-admin/firestore'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase-admin'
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
      // Repair the public projection even when XP has not changed. Only
      // explicitly public fields leave the canonical private account.
      const text=(...values:unknown[])=>values.find(v=>typeof v==='string'&&v.trim()) as string|undefined
      const count=(...values:unknown[])=>values.find(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0) as number|undefined
      const projection={
        uid:user.uid,...progress,
        displayName:text(data.displayName,data.name,data.username)||'Jogador',
        district:text(data.district,data.region,data.representedDistrict)||'',
        city:text(data.city,data.representedCity)||'',
        gamesPlayed:count(data.gamesPlayed,data.stats?.totalGames)||0,
        streak:count(data.streak)||0,
        ...(text(data.photoURL,data.avatar)?{photoURL:text(data.photoURL,data.avatar)}:{}),
        ...(text(data.equippedFrame,data.equipped?.frameId)?{equippedFrame:text(data.equippedFrame,data.equipped?.frameId)}:{}),
        ...(text(data.equippedTitle,data.title)?{equippedTitle:text(data.equippedTitle,data.title)}:{}),
        ...(text(data.equippedTitleId,data.equipped?.titleId)?{equippedTitleId:text(data.equippedTitleId,data.equipped?.titleId)}:{}),
      }
      if (!p.exists || Object.entries(projection).some(([key,value])=>p.get(key)!==value)) {
        tx.set(mirror,{...projection,updatedAt:FieldValue.serverTimestamp()},{merge:true})
      }
      return progress
    })
    return progress ? NextResponse.json({success:true,...progress}) : NextResponse.json({error:'Perfil ainda não disponível.'},{status:409})
  } catch {
    return NextResponse.json({error:'Sincronização indisponível.'},{status:503})
  }
}
