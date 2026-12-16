import { getAdminApp, getAdminCredentials } from '@/lib/firebase-admin'

/**
 * Validate the ID token against Firebase's official accounts:lookup endpoint.
 * The Auth Admin SDK's JWT dependency cannot load on some deployed Node runtimes.
 * Never use the application's legacy permissive ID-token verifier here.
 */
export type VerifiedPlayerIdentity = {
  uid: string; anonymous: boolean; authTime: number;
  email?: string; emailVerified?: boolean; name?: string; picture?: string;
  providers?: Array<{ providerId: string; email?: string }>;
  customClaims?: Record<string, unknown>;
  firebase: { sign_in_provider: string };
}
export async function verifyStrictPlayerIdentity(token: string): Promise<VerifiedPlayerIdentity | null> {
  // Explicit local demo only. Never change which tokens production accepts.
  if (process.env.NODE_ENV === 'development' && process.env.ACORDA_GHOST_TEST === '1' &&
      getAdminCredentials().projectId === 'demo-acorda-rivais' &&
      /^(127\.0\.0\.1|localhost):[1-9][0-9]{0,4}$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST || '') &&
      /^(127\.0\.0\.1|localhost):[1-9][0-9]{0,4}$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) {
    if (!token || token.length > 16_384) return null
    try {
      const { getAuth } = await import('firebase-admin/auth')
      const data = await getAuth(getAdminApp()).verifyIdToken(token, true)
      if (data.aud !== 'demo-acorda-rivais' || typeof data.firebase?.sign_in_provider !== 'string') return null
      return { uid:data.uid, anonymous:data.firebase.sign_in_provider==='anonymous', authTime:data.auth_time,
        email:data.email, emailVerified:data.email_verified, name:data.name, picture:data.picture,
        firebase:{sign_in_provider:data.firebase.sign_in_provider} }
    } catch { return null }
  }
  try {
    if (token.length > 16_384 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null
    const [headerPart, claimsPart] = token.split('.')
    const header = JSON.parse(Buffer.from(headerPart, 'base64url').toString('utf8'))
    const claims = JSON.parse(Buffer.from(claimsPart, 'base64url').toString('utf8'))
    const { projectId } = getAdminCredentials()
    const now = Math.floor(Date.now() / 1000)
    // Reject malformed and foreign-project tokens before calling Google.
    // These claims become trusted only upon successful verification by Google.
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid ||
        claims.aud !== projectId || claims.iss !== `https://securetoken.google.com/${projectId}` ||
        typeof claims.sub !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(claims.sub) ||
        typeof claims.exp !== 'number' || claims.exp <= now ||
        typeof claims.iat !== 'number' || claims.iat > now + 60 ||
        typeof claims.auth_time !== 'number' || claims.auth_time > now + 60 ||
        typeof claims.firebase?.sign_in_provider !== 'string') return null

    // Same public web API key used by the application's Firebase Auth client.
    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyAitsm_neLuW95B5spzFIyjzhJWUeF3FzE'
    // A provider outage is not an invalid credential. Retry transient network
    // and 5xx failures once within a bounded budget; avoid retrying a quota
    // response or treating a configuration error as an account takeover.
    const url = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`
    let data: any
    for (let attempt=0;attempt<2;attempt++) {
      let response: Response
      try {
        response = await fetch(url, {
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({idToken:token}), cache:'no-store',
          signal:AbortSignal.timeout(attempt===0?3000:4000),
        })
      } catch {
        if(attempt===0)continue
        throw new Error('AUTH_VERIFICATION_UNAVAILABLE')
      }
      if(response.status>=500&&attempt===0)continue
      if(response.status>=500||response.status===429)throw new Error('AUTH_VERIFICATION_UNAVAILABLE')
      try {data=await response.json()} catch {throw new Error('AUTH_VERIFICATION_UNAVAILABLE')}
      if(!response.ok){
        const code=typeof data?.error?.message==='string'?data.error.message.split(' : ')[0]:''
        if(['INVALID_ID_TOKEN','TOKEN_EXPIRED','USER_DISABLED','USER_NOT_FOUND','CREDENTIAL_TOO_OLD_LOGIN_AGAIN'].includes(code))return null
        throw new Error('AUTH_VERIFICATION_UNAVAILABLE')
      }
      break
    }
    if(!data||!Array.isArray(data.users))throw new Error('AUTH_VERIFICATION_UNAVAILABLE')
    const account = Array.isArray(data.users) && data.users.length === 1 ? data.users[0] : null
    if (!account || account.localId !== claims.sub || account.disabled === true) return null
    const validSince = Number(account.validSince || 0)
    if (!Number.isFinite(validSince) || claims.auth_time < validSince) return null
    const providers = Array.isArray(account.providerUserInfo)
      ? account.providerUserInfo.filter((p: any) => typeof p?.providerId === 'string').map((p: any) => ({
          providerId: p.providerId, email: typeof p.email === 'string' ? p.email : undefined,
        }))
      : []
    let customClaims: Record<string, unknown> = {}
    if (typeof account.customAttributes === 'string') {
      try {
        const parsed = JSON.parse(account.customAttributes)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) customClaims = parsed
      } catch { /* malformed privileged attributes must not grant access */ }
    }
    return {
      uid: account.localId, anonymous: claims.firebase.sign_in_provider === 'anonymous',
      authTime: claims.auth_time, email: typeof account.email === 'string' ? account.email : undefined,
      emailVerified: typeof account.emailVerified === 'boolean' ? account.emailVerified : undefined,
      name: typeof account.displayName === 'string' ? account.displayName : undefined,
      picture: typeof account.photoUrl === 'string' ? account.photoUrl : undefined,
      providers, customClaims, firebase: { sign_in_provider: claims.firebase.sign_in_provider },
    }
  } catch (error) {
    // Invalid tokens are rejected. A transient verifier outage is distinguishable
    // from an explicit revocation so the client can lock and retry.
    if (error instanceof SyntaxError) return null
    throw error
  }
}

export async function verifyPersonalAvatarSession(token: string): Promise<{ uid: string; anonymous: boolean } | null> {
  try {
    const identity = await verifyStrictPlayerIdentity(token)
    return identity ? { uid: identity.uid, anonymous: identity.anonymous } : null
  } catch { return null }
}
