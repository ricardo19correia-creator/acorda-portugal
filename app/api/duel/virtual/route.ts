import { NextResponse } from 'next/server'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { matchStartBlock } from '@/lib/admin-game-settings'
import { attachVirtualOpponent, tickVirtualOpponent } from '@/lib/virtual-opponents'
export const dynamic='force-dynamic'
export const runtime='nodejs'
export async function POST(request:Request){
  try{
    const token=request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1]
    const identity=token?await verifyPlayerSession(request,token).catch(()=>null):null
    if(!identity)return NextResponse.json({error:'Não autorizado'},{status:401})
    const {action,duelId}=await request.json()
    if(action==='join'){
      const blocked=await matchStartBlock(true)
      if(blocked)return NextResponse.json({error:blocked},{status:503})
      return NextResponse.json(await attachVirtualOpponent(getAdminFirestore(),identity.uid,duelId))
    }
    if(action==='tick')return NextResponse.json(await tickVirtualOpponent(getAdminFirestore(),identity.uid,duelId))
    return NextResponse.json({error:'Ação inválida.'},{status:400})
  }catch(e){console.error('[virtual opponent]',e);return NextResponse.json({error:'Falha ao sincronizar adversário virtual.'},{status:500})}
}
