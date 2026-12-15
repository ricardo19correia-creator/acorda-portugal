import { NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Authorization' }
const errors: Record<string, string> = {
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Limite de envios atingido. Tenta novamente mais tarde.',
  QUOTA_EXCEEDED: 'Limite de envios atingido. Tenta novamente mais tarde.',
  EMAIL_NOT_FOUND: 'Email da conta indisponível. Volta a entrar.',
  INVALID_ID_TOKEN: 'Sessão inválida. Volta a entrar.',
  TOKEN_EXPIRED: 'Sessão expirada. Volta a entrar.',
  USER_DISABLED: 'Conta indisponível.',
  USER_NOT_FOUND: 'Conta indisponível.',
  OPERATION_NOT_ALLOWED: 'O serviço de confirmação está indisponível.',
  INVALID_EMAIL: 'Email da conta inválido.',
}

export async function POST(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]+[.][A-Za-z0-9_-]+[.][A-Za-z0-9_-]+)$/)?.[1]
  if (!token || token.length > 16384) return NextResponse.json({ok:false,error:'Inicia sessão novamente.'},{status:401,headers})
  // The provider validates the ID token and derives the destination from it.
  // Never accept a recipient, project, or action URL from the caller.
  const key = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyAitsm_neLuW95B5spzFIyjzhJWUeF3FzE'
  try {
    const response = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key='+encodeURIComponent(key), {
      method:'POST', headers:{'Content-Type':'application/json','X-Firebase-Locale':'pt-PT'},
      body: JSON.stringify({requestType:'VERIFY_EMAIL',idToken:token}), cache:'no-store', signal:AbortSignal.timeout(12000),
    })
    if (response.ok) {
      console.info('[EMAIL_VERIFICATION] Firebase accepted request')
      return NextResponse.json({ok:true},{headers})
    }
    const result = await response.json().catch(()=>null)
    const raw = typeof result?.error?.message === 'string' ? result.error.message.split(' : ')[0] : ''
    const code = /^[A-Z_]{1,70}$/.test(raw) ? raw : 'UNKNOWN'
    console.warn('[EMAIL_VERIFICATION] Firebase rejected request', {status:response.status,code})
    return NextResponse.json({ok:false,error:errors[code]||'Não foi possível solicitar o email de confirmação. Tenta novamente.'},{status:response.status===429||code==='QUOTA_EXCEEDED'||code==='TOO_MANY_ATTEMPTS_TRY_LATER'?429:response.status===400?400:503,headers})
  } catch {
    console.warn('[EMAIL_VERIFICATION] Firebase request unavailable')
    return NextResponse.json({ok:false,error:'Serviço de email temporariamente indisponível. Tenta novamente.'},{status:503,headers})
  }
}
