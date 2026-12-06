import { verifyPlayerSession } from '@/lib/exclusive-session'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminApp, getAdminFirestore } from '@/lib/firebase-admin'
import { getAuth } from 'firebase-admin/auth'
export const dynamic = 'force-dynamic'
export async function POST(request: NextRequest) {
 try {
  const token=request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1]
  const decoded=token?await verifyPlayerSession(request, token).catch(()=>null):null
  if(!decoded)return NextResponse.json({error:'Não autorizado'},{status:401})
  const {duelId,action='surrender'}=await request.json()
  if(typeof duelId!=='string'||!duelId||duelId.includes('/')||!['surrender','heartbeat'].includes(action))return NextResponse.json({error:'Pedido inválido'},{status:400})
  const db=getAdminFirestore(), ref=db.collection('duels').doc(duelId)
  const result=await db.runTransaction(async(tx:any)=>{
   const snap=await tx.get(ref);if(!snap.exists)return {ok:false}
   const d=snap.data(),uid=decoded.uid
   const side=d.playerA?.uid===uid?'A':d.playerB?.uid===uid?'B':null
   if(!side)return {ok:false}
   if(d.status==='finished')return {ok:true,finished:true}
   if(!['playing','matched'].includes(d.status)||!d.playerA?.uid||!d.playerB?.uid)return {ok:false}
   const now=Date.now(), other=side==='A'?'B':'A'
   const presenceRef=ref.collection('serverPresence').doc('state')
   const ps=await tx.get(presenceRef), presence=ps.data()||{}
   const otherSeen=Number(presence[other]||0)
   const baseline=Number(presence.started||now)
   const timeout=action==='heartbeat'&&now-Math.max(otherSeen,baseline)>15000&&now-Number(presence[side]||0)<10000&&!d['player'+other]?.finished
   if(action==='heartbeat')tx.set(presenceRef,{[side]:now,started:baseline},{merge:true})
   if(action==='surrender'||timeout){
    const loser=action==='surrender'?side:other, winner=loser==='A'?'B':'A'
    tx.update(ref,{status:'finished',winnerUid:d['player'+winner].uid,winnerReason:'opponent_forfeit',abandonedBy:d['player'+loser].uid,surrenderedBy:d['player'+loser].uid,finishedAt:now})
    return {ok:true,finished:true}
   }
   return {ok:true,finished:false}
  })
  return NextResponse.json(result,{status:result.ok?200:409})
 }catch(e){console.error('[duel presence]',e);return NextResponse.json({error:'Falha ao sincronizar duelo'},{status:500})}
}
