import { NextResponse } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { matchmaking, operateMatch, daily, clubs, claimWeek, friendship } from '@/lib/competition-server'
export const dynamic='force-dynamic'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store'}
export async function GET(){
  return NextResponse.json({error:'A Competição Nacional deixou de estar disponível.'},{status:410,headers})
}
export async function POST(req:Request){
  try{
    const body=await req.json()
    // No new entries in this retired competition. Existing games, cancellations and earned claims remain settleable.
    if(!body || body.mode==='board' || (body.mode==='queue'&&['search','create','join'].includes(body.action)) || (body.mode==='daily'&&body.action==='start') || (body.mode==='clubs'&&['create','join'].includes(body.action)) || (body.mode==='friends'&&['add'].includes(body.action)))return NextResponse.json({error:'A Competição Nacional deixou de estar disponível.'},{status:410,headers})
    const identity=await verifyPlayerSession(req)
    if(!identity)return NextResponse.json({error:'Inicia sessão para participar.'},{status:401,headers})
    const db=getAdminFirestore(),uid=identity.uid
    let result:any
    switch(body.mode){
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
