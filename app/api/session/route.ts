import { NextResponse } from 'next/server'
import { bearerToken, cookieSecret, openPlayerSession, closePlayerSession, isRegisteredPlayerIdentity, SESSION_COOKIE } from '@/lib/exclusive-session'
import { verifyStrictPlayerIdentity } from '@/lib/personal-avatar-auth'
import { grantLaunchOwnerCredit } from '@/lib/launch-owner-credit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store' }
const cookieOptions = { httpOnly:true, secure:true, sameSite:'lax' as const, path:'/', maxAge: 60*60*24*365 }

export async function POST(request: Request) {
  let stage: 'identity' | 'lease' = 'identity'
  try {
    const token = bearerToken(request)
    if (!token) return NextResponse.json({ok:false,code:'AUTH_REQUIRED'}, {status:401,headers})
    const data = await request.json().catch(()=>({}))
    if (!['claim','restore','status','logout'].includes(data.action)) return NextResponse.json({ok:false,code:'INVALID_ACTION'}, {status:400,headers})
    const identity = await verifyStrictPlayerIdentity(token)
    if (!isRegisteredPlayerIdentity(identity)) {
      console.warn('[SESSION] identity rejected', data.action)
      return NextResponse.json({ok:false,code:'AUTH_REQUIRED'}, {status:401,headers})
    }
    stage = 'lease'
    const secret = cookieSecret(request)
    if (data.action === 'logout') {
      const closed = await closePlayerSession(identity, secret)
      const response = NextResponse.json({ok:true,closed}, {headers})
      // An old browser may clear only its own cookie, not the current lease.
      response.cookies.set(SESSION_COOKIE, '', {...cookieOptions,maxAge:0})
      return response
    }
    const result = await openPlayerSession(identity, secret, data.action, data)
    if (!result) {
      // Do not log player identifiers, tokens, cookies or recovery credentials.
      console.warn('[SESSION] lease rejected', data.action, {cookiePresent: Boolean(secret)})
      return NextResponse.json({ok:false,code:'SESSION_REPLACED',error:'Não foi possível confirmar a sessão deste dispositivo. Inicia sessão novamente.'}, {status:409,headers})
    }
    // A verified, active session retries the one-time launch credit after profile creation.
    try { await grantLaunchOwnerCredit(identity) } catch { console.warn('[SESSION] Launch credit temporarily unavailable') }
    const response = NextResponse.json({ok:true,sessionId:result.sessionId}, {headers})
    // Renew the persistent cookie on a validated restore, not on page close.
    // Never emit a cookie for a failed or displaced device.
    if (result.secret || (data.action === 'restore' && secret)) response.cookies.set(SESSION_COOKIE, result.secret || secret, cookieOptions)
    if (data.action === 'claim') console.info('[SESSION] claim accepted')
    return response
  } catch {
    // Safe diagnosis: no credentials, player IDs, cookies or provider bodies.
    console.warn('[SESSION] Temporary verification failure:', stage)
    return NextResponse.json({ok:false,code:'SESSION_UNAVAILABLE',error:'Não foi possível verificar a sessão. Tenta novamente.'}, {status:503,headers})
  }
}
