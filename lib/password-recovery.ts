import { sendEmailVerification, sendPasswordResetEmail, type Auth, type User } from 'firebase/auth'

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

/** Firebase sends the one-time verification link; no transactional email provider is required. */
export async function requestEmailVerification(auth: Auth, user: User): Promise<void> {
  if (auth.currentUser?.uid !== user.uid || user.isAnonymous || !user.email) throw new Error('Email da conta indisponível. Volta a entrar.')
  if (user.emailVerified) return
  auth.languageCode = 'pt-PT'
  await sendEmailVerification(user)
}

/** A delivery failure must never turn a completed registration into a failed account. */
export async function sendRegistrationVerification(auth: Auth, user: User): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      requestEmailVerification(auth, user),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Verification delivery timeout')), 5000) }),
    ])
    return true
  } catch {
    console.warn('[AUTH] Verification email unavailable; player can retry from account settings.')
    return false
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}
