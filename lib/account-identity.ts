export type AccountIdentity = {
  uid: string
  email: string | null
  emailVerified: boolean | null
  providerIds: string[]
}
type Provider = { providerId: string; email?: string | null }

/** Use only the Auth record, never the editable player profile or localStorage. */
export function resolveAccountIdentity(
  uid: string,
  email: string | null | undefined,
  emailVerified: boolean | null | undefined,
  providers: Provider[],
): AccountIdentity {
  const primary = typeof email === 'string' && email.trim() ? email.trim() : null
  const providerEmails = [...new Set(providers.map(p => p.email?.trim()).filter((e): e is string => Boolean(e)))]
  return {
    uid,
    email: primary || (providerEmails.length === 1 ? providerEmails[0] : null),
    // A linked provider address is not proof of verification of the account email.
    emailVerified: primary && typeof emailVerified === 'boolean' ? emailVerified : null,
    providerIds: [...new Set(providers.map(p => p.providerId).filter(Boolean))],
  }
}
