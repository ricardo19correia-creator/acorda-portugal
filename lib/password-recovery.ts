import { sendPasswordResetEmail, type Auth, type User } from 'firebase/auth'

export const PASSWORD_RECOVERY_MESSAGE =
  'Se existir uma conta associada a este email, receberás uma ligação segura para recuperar a palavra-passe. Verifica também o spam.'

/** Preserve Firebase's one-time code, localization and abuse protections. */
export async function requestPasswordRecovery(auth: Auth, email: string): Promise<void> {
  auth.languageCode = 'pt-PT'
  try {
    await sendPasswordResetEmail(auth, email.trim())
  } catch (error) {
    // Identical user-facing outcome for an unknown account.
    if ((error as { code?: string })?.code !== 'auth/user-not-found') throw error
  }
}

/** Firebase sends the one-time link to the address bound to the signed-in UID. */
export async function requestEmailVerification(auth: Auth, user: User): Promise<void> {
  if (auth.currentUser?.uid !== user.uid || user.isAnonymous || !user.email) throw new Error('Email da conta indisponível. Volta a entrar.')
  if (user.emailVerified) return
  const token = await user.getIdToken()
  if (auth.currentUser?.uid !== user.uid) throw new Error('A conta ativa mudou.')
  const response = await fetch('/api/account/verification-email', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token },
    cache: 'no-store', signal: AbortSignal.timeout(20000),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || result?.ok !== true) throw new Error(result?.error || 'Não foi possível solicitar o email de confirmação. Tenta novamente.')
}

/** Never report a failed email request as a failed registration. */
export async function sendRegistrationVerification(auth: Auth, user: User): Promise<boolean> {
  try { await requestEmailVerification(auth, user); return true }
  catch { return false }
}
