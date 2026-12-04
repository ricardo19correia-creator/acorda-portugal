import { getAdminCredentials } from '@/lib/firebase-admin'

/**
 * Validate the ID token against Firebase's official accounts:lookup endpoint.
 * The Auth Admin SDK's JWT dependency cannot load on some deployed Node runtimes.
 * Never use the application's legacy permissive ID-token verifier here.
 */
export async function verifyPersonalAvatarSession(token: string): Promise<{ uid: string; anonymous: boolean } | null> {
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
    const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) return null
    const data = await response.json()
    const account = Array.isArray(data.users) && data.users.length === 1 ? data.users[0] : null
    if (!account || account.localId !== claims.sub || account.disabled === true) return null
    const validSince = Number(account.validSince || 0)
    if (!Number.isFinite(validSince) || claims.auth_time < validSince) return null
    return { uid: account.localId, anonymous: claims.firebase.sign_in_provider === 'anonymous' }
  } catch {
    // Network failures, unexpected replies and invalid tokens all fail closed.
    return null
  }
}
