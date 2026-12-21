import { NextResponse } from 'next/server'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { UsernamePolicyError } from '@/lib/username-policy'
import { saveReservedUsername } from '@/lib/username-reservation'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
const headers = {'Cache-Control':'private, no-store', Vary:'Authorization, Cookie'}
const statusByReason = {invalid:400,taken:409,balance:409,confirm:409,inactive:503,unavailable:503,profile:403}

export async function POST(request:Request) {
  const identity=await verifyPlayerSession(request)
  if(!identity)return NextResponse.json({error:'Não foi possível confirmar a sessão.'},{status:401,headers})
  try {
    const body=await request.json().catch(()=>null)
    if(typeof body?.name!=='string'||body.name.length>192)
      return NextResponse.json({reason:'invalid',error:'Escolhe um nome de utilizador válido.'},{status:400,headers})
    const write=await saveReservedUsername(getAdminFirestore(),identity.uid,{
      proposed:body.name,expectedCurrentName:body.expectedCurrentName,confirmCost:body.confirmCost,initial:body.initial===true
    })
    return NextResponse.json({displayName:write.name,charge:write.charge,coins:write.balance,unchanged:write.unchanged},{headers})
  } catch(error) {
    if(error instanceof UsernamePolicyError)
      return NextResponse.json({reason:error.reason,error:error.message},{status:statusByReason[error.reason],headers})
    return NextResponse.json({error:'Não foi possível guardar o nome. Tenta novamente.'},{status:503,headers})
  }
}
