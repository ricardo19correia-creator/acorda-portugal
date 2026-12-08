import { matchStartBlock } from '@/lib/admin-game-settings'
import { NextResponse } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { competitionBoard, matchmaking, operateMatch, daily, clubs, claimWeek, friendship } from '@/lib/competition-server'
export const dynamic='force-dynamic'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store'}
export async function GET(){
  try{return NextResponse.json(await competitionBoard(getAdminFirestore()),{headers})}
  catch{return NextResponse.json({error:'Competições temporariamente indisponíveis.'},{status:503,headers})}
}
export async function POST(req:Request){
  try{
    const identity=await verifyPlayerSession(req)
    if(!identity)return NextResponse.json({error:'Inicia sessão para participar.'},{status:401,headers})
    const body=await req.json()
    if((body.mode==='queue'&&['search','create','join'].includes(body.action))||(body.mode==='daily'&&body.action==='start')){const blocked=await matchStartBlock(body.mode==='queue');if(blocked)return NextResponse.json({error:blocked},{status:503,headers})}
    const db=getAdminFirestore(),uid=identity.uid
    let result:any
    switch(body.mode){
      case 'board':result=await competitionBoard(db,uid);break
      case 'queue':if(!['search','cancel','create','join','resume'].includes(body.action))throw new Error('Ação inválida.');result=await matchmaking(db,uid,body.action,body);break
      case 'match':if(!['poll','answer','surrender'].includes(body.action))throw new Error('Ação inválida.');result=await operateMatch(db,uid,body);break
      case 'daily':if(!['start','answer'].includes(body.action))throw new Error('Ação inválida.');result=await daily(db,uid,body);break
      case 'clubs':if(!['create','join','view','leave'].includes(body.action))throw new Error('Ação inválida.');result=await clubs(db,uid,body);break
      case 'friends':if(!['view','add','remove'].includes(body.action))throw new Error('Ação inválida.');result=await friendship(db,uid,body);break
      case 'claimWeek':result=await claimWeek(db,uid);break
      default:return NextResponse.json({error:'Modo inválido.'},{status:400,headers})
    }
    return NextResponse.json(result,{headers})
  }catch(e){console.error('[COMPETITION]',e instanceof Error?e.message:'unknown');return NextResponse.json({error:e instanceof Error&&/^(Começa|Completa|Código|Sala|Não pertences|Grupo|Este grupo|O grupo|Escolhe|Não existe|Banco|Não foi possível)/.test(e.message)?e.message:'Não foi possível concluir. Tenta novamente.'},{status:400,headers})}
}
