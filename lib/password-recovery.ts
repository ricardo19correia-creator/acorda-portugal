import { sendPasswordResetEmail, type Auth } from 'firebase/auth'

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
