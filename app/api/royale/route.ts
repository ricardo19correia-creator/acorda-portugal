import { NextResponse } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { matchStartBlock } from '@/lib/admin-game-settings'
import { royale } from '@/lib/royale-server'
export const dynamic='force-dynamic'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store','Vary':'Authorization'}
export async function POST(req:Request){
  try{
    const identity=await verifyPlayerSession(req)
    if(!identity)return NextResponse.json({error:'Inicia sessão para participar.'},{status:401,headers})
    const body=await req.json()
    if(!body||typeof body!=='object'||Array.isArray(body))return NextResponse.json({error:'Pedido inválido.'},{status:400,headers})
    if(body.action==='join'){const blocked=await matchStartBlock(true);if(blocked)return NextResponse.json({error:blocked},{status:503,headers})}
    return NextResponse.json(await royale(getAdminFirestore(),identity.uid,body),{headers})
  }catch(e){
    const message=e instanceof Error?e.message:''
    console.error('[ROYALE]',message.slice(0,200))
    return NextResponse.json({error:/^(Completa primeiro|A inscrição|A sala do Grande|Banco de perguntas|Ação inválida|Modo inválido|Sala inválida)/.test(message)?message:'Não foi possível concluir o pedido. Tenta novamente.'},{status:400,headers})
  }
}
