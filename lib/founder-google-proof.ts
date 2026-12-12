import { createPublicKey, verify } from 'node:crypto'

export const FOUNDER_EMAIL = 'ricardo19correia@gmail.com'
const clients = [
  process.env.GOOGLE_OAUTH_CLIENT_ID,
  process.env.GOOGLE_CLIENT_ID,
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
].filter((v): v is string => !!v)

export function ownerProofClaims(claims: any, now: number, audiences: string[] = clients): string | null {
  if (!claims || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)) return null
  if (typeof claims.aud !== 'string' || !audiences.includes(claims.aud)) return null
  if (claims.azp && !audiences.includes(claims.azp)) return null
  if (!Number.isSafeInteger(claims.exp) || claims.exp <= now || !Number.isSafeInteger(claims.iat) || claims.iat > now + 60 || now - claims.iat > 600) return null
  if (claims.email_verified !== true || typeof claims.email !== 'string' || claims.email.trim().toLowerCase() !== FOUNDER_EMAIL) return null
  if (typeof claims.sub !== 'string' || !/^[0-9]{1,128}$/.test(claims.sub)) return null
  return claims.sub
}

export async function verifyGoogleOwnerProof(token: unknown, configuredClients: string[] = []): Promise<string | null> {
  if (typeof token !== 'string' || token.length > 16384 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null
  const [headerPart, claimsPart, signature] = token.split('.')
  let header: any, claims: any
  try {
    header = JSON.parse(Buffer.from(headerPart, 'base64url').toString('utf8'))
    claims = JSON.parse(Buffer.from(claimsPart, 'base64url').toString('utf8'))
  } catch { return null }
  if (header?.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) return null
  const subject = ownerProofClaims(claims, Math.floor(Date.now()/1000), [...clients, ...configuredClients])
  if (!subject) return null
  const response = await fetch('https://www.googleapis.com/oauth2/v3/certs', {cache:'no-store',signal:AbortSignal.timeout(5000)})
  if (!response.ok) throw new Error('GOOGLE_KEYS_UNAVAILABLE')
  const data = await response.json()
  const jwk = Array.isArray(data.keys) && data.keys.find((k: any)=>k.kid===header.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'))
  if (!jwk) return null
  try {
    const key = createPublicKey({key:jwk,format:'jwk'})
    return verify('RSA-SHA256', Buffer.from(headerPart+'.'+claimsPart), key, Buffer.from(signature,'base64url')) ? subject : null
  } catch { return null }
}

// Google tokeninfo is called directly by the server, never trusted from the client.
// Accept both documented OpenID and older Google response field names.
export function verifiedGoogleOwnerSubject(claims: any): string | null {
  const subject = claims?.sub || claims?.user_id || claims?.id
  const verified = claims?.email_verified === true || claims?.email_verified === 'true' || claims?.verified_email === true
  return verified && typeof claims?.email === 'string' && claims.email.trim().toLowerCase() === FOUNDER_EMAIL &&
    typeof subject === 'string' && /^\d{1,128}$/.test(subject) ? subject : null
}
export function trustedGoogleAccessMetadata(meta: any, allowed: string[]): boolean {
  const aud = meta?.aud || meta?.audience || meta?.issued_to || meta?.azp
  if (typeof aud !== 'string' || !allowed.includes(aud) || !Number.isFinite(Number(meta?.expires_in)) || Number(meta.expires_in) <= 0) return false
  if (meta.azp && !allowed.includes(meta.azp)) return false
  if (meta.issued_to && !allowed.includes(meta.issued_to)) return false
  return true
}
// Require a valid access token for a configured OAuth client and independently
// verified owner email. The calling route also checks the exact archived
// Google subject and migration records before changing any provider binding.
export async function verifyGoogleOwnerAccess(token: unknown, configuredClients: string[]): Promise<string | null> {
  if(typeof token!=='string'||token.length>8192||!/^[-\w.]+$/.test(token))return null
  const allowed=[...clients,...configuredClients]
  if(!allowed.length)return null
  const info=await fetch('https://oauth2.googleapis.com/tokeninfo?'+new URLSearchParams({access_token:token}),{cache:'no-store',signal:AbortSignal.timeout(5000)})
  if(!info.ok){console.info('[AUTH PROOF] access metadata unavailable',info.status);return null}
  const meta=await info.json()
  if(!trustedGoogleAccessMetadata(meta,allowed)){console.info('[AUTH PROOF] access audience or lifetime rejected');return null}
  const expected=meta.sub||meta.user_id
  const direct=verifiedGoogleOwnerSubject(meta)
  if(direct&&(!expected||expected===direct))return direct
  // Legacy Google OAuth credentials may expose verified_email via v2 rather
  // than the OIDC userinfo endpoint. Both responses come from Google directly.
  for(const endpoint of ['https://openidconnect.googleapis.com/v1/userinfo','https://www.googleapis.com/oauth2/v2/userinfo']){
    const user=await fetch(endpoint,{headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(5000)})
    if(!user.ok)continue
    const subject=verifiedGoogleOwnerSubject(await user.json())
    if(subject&&(!expected||expected===subject))return subject
  }
  console.info('[AUTH PROOF] access identity lacks verified owner email or subject')
  return null
}

/** Call only AFTER server-side Firebase token validation, for the exact archived
 * source UID. Require corroborating current Auth record and signed token claims.
 * Never infer verified ownership from a profile, UID alone, or client input. */
export function verifiedFirebaseGoogleOwnerSubject(identity: any, claims: any, source: any, now: number): string | null {
  const norm=(value:unknown)=>typeof value==='string'?value.trim().toLowerCase():''
  if(!identity||identity.anonymous||identity.firebase?.sign_in_provider!=='google.com'||identity.emailVerified!==true||norm(identity.email)!==FOUNDER_EMAIL||
     !Number.isSafeInteger(identity.authTime)||identity.authTime>now+60||now-identity.authTime>300||
     claims?.sub!==identity.uid||claims.auth_time!==identity.authTime||claims.firebase?.sign_in_provider!=='google.com'||claims.email_verified!==true||norm(claims.email)!==FOUNDER_EMAIL||
     source?.localId!==identity.uid||source.disabled===true||source.emailVerified!==true||norm(source.email)!==FOUNDER_EMAIL) return null
  const providers=Array.isArray(source.providerUserInfo)?source.providerUserInfo.filter((p:any)=>p.providerId==='google.com'):[]
  if(providers.length!==1||norm(providers[0].email)!==FOUNDER_EMAIL)return null
  const subject=providers[0].rawId||providers[0].federatedId
  const signed=claims.firebase?.identities?.['google.com']
  return typeof subject==='string'&&/^\d{1,128}$/.test(subject)&&Array.isArray(signed)&&signed.length===1&&signed[0]===subject?subject:null
}
