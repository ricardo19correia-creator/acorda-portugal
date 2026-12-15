import { getAdminApp, getAdminCredentials } from '@/lib/firebase-admin'

// The deployed CommonJS Firebase Auth SDK cannot load jose. Use the same
// service-account OAuth credential and official Identity Toolkit REST API.
export async function deleteFirebaseAuthAccount(uid: string): Promise<void> {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) throw new Error('UID inválido.')
  const credential = getAdminApp().options.credential
  if (!credential) throw new Error('Firebase Auth indisponível.')
  const { access_token } = await credential.getAccessToken()
  const { projectId } = getAdminCredentials()
  const response = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:delete', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ localId: uid, targetProjectId: projectId }),
    cache: 'no-store', signal: AbortSignal.timeout(15000),
  })
  if (response.ok) return
  const body = await response.json().catch(() => null)
  if (response.status === 400 && body?.error?.message === 'USER_NOT_FOUND') return
  throw new Error('Não foi possível confirmar a eliminação no Firebase Authentication.')
}
