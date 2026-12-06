import { verifyPlayerSession } from '@/lib/exclusive-session'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminAuth, getAdminFirestore } from '@/lib/firebase-admin'
import { mapDocToRankingPlayer } from '@/lib/rankings'
import { buildProgressShare, type ShareBoard } from '@/lib/progress-share'
import { signProgressShare } from '@/lib/progress-share-token'
import { GET as getRankingBoard } from '../rankings/route'

export const dynamic='force-dynamic'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store'}

/** Read the authenticated player's saved progress, not the client-supplied
 * numbers. A complete current board is optional; unverified ranks are omitted. */
export async function POST(request:NextRequest) {
  try {
    const bearer=request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
    const user=bearer?await verifyPlayerSession(request, bearer).catch(()=>null):null
    if(!user?.uid)return NextResponse.json({error:'Sessão inválida.'},{status:401,headers})
    const db=getAdminFirestore()
    const [snapshot,deleted]=await Promise.all([
      db.collection('users').doc(user.uid).get(),
      db.collection('deleted_accounts').doc(user.uid).get(),
    ])
    if(!snapshot.exists||deleted.exists)return NextResponse.json({error:'Perfil indisponível.'},{status:404,headers})
    const data=snapshot.data()||{}
    const player=mapDocToRankingPlayer(user.uid,{...data,email:undefined})
    let board:ShareBoard|null=null
    try {
      // Reuse the same official ranking query and exclusions as the Hall da Glória.
      let timeout:ReturnType<typeof setTimeout>|undefined
      const result=await Promise.race([
        getRankingBoard(new NextRequest(new URL('/api/rankings?mode=arena',request.url))),
        new Promise<never>((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Ranking timeout')),6000)}),
      ]).finally(()=>{if(timeout)clearTimeout(timeout)})
      const raw=await result.json()
      if(result.ok&&raw.success&&Array.isArray(raw.players)&&typeof raw.partial==='boolean')board={players:raw.players,partial:raw.partial}
    } catch { /* XP and level remain confirmed; do not fabricate positions. */ }
    const progress=buildProgressShare(player,board)
    const token=signProgressShare(progress)
    return NextResponse.json({success:true,progress,shareUrl:`https://acordaportugal.pt/progresso/${token}`},{headers})
  }catch{return NextResponse.json({error:'Não foi possível confirmar o progresso.'},{status:503,headers})}
}
