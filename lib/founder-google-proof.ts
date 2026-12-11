import { createPublicKey, verify } from 'node:crypto'

export const FOUNDER_EMAIL = 'ricardo19correia@gmail.com'
const clients = [
  '130539395859-acordaportugal.apps.googleusercontent.com',
  '130539395859-webclient.apps.googleusercontent.com',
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

export async function verifyGoogleOwnerProof(token: unknown): Promise<string | null> {
  if (typeof token !== 'string' || token.length > 16384 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null
  const [headerPart, claimsPart, signature] = token.split('.')
  let header: any, claims: any
  try {
    header = JSON.parse(Buffer.from(headerPart, 'base64url').toString('utf8'))
    claims = JSON.parse(Buffer.from(claimsPart, 'base64url').toString('utf8'))
  } catch { return null }
  if (header?.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) return null
  const subject = ownerProofClaims(claims, Math.floor(Date.now()/1000))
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
