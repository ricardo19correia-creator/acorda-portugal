import { NextResponse } from 'next/server'
import { bearerToken, cookieSecret } from '@/lib/exclusive-session'
import { verifyStrictPlayerIdentity } from '@/lib/personal-avatar-auth'
import { readVerifiedPresence, writeVerifiedPresence } from '@/lib/presence-server'
export const dynamic='force-dynamic'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store, max-age=0'}
export async function GET(){
  try{return NextResponse.json(await readVerifiedPresence(),{headers})}
  catch{return NextResponse.json({error:'PRESENCE_UNAVAILABLE'},{status:503,headers})}
}
export async function POST(req:Request){
  try{
    const token=bearerToken(req),secret=cookieSecret(req)
    if(!token||!secret)return NextResponse.json({ok:false},{status:401,headers})
    const identity=await verifyStrictPlayerIdentity(token)
    if(!identity||identity.anonymous)return NextResponse.json({ok:false},{status:401,headers})
    const body=await req.json().catch(()=>({}))
    if(!['heartbeat','offline'].includes(body.action))return NextResponse.json({ok:false},{status:400,headers})
    const ok=await writeVerifiedPresence(identity,secret,body)
    return NextResponse.json({ok},{status:ok?200:409,headers})
  }catch{return NextResponse.json({ok:false},{status:503,headers})}
}
