import { usernameKey } from '@/lib/username-policy'

export function legacyNames(data:Record<string,unknown>, origin:'users'|'publicProfiles') {
  if(data.usernamePending===true) return { primary:'', keys:[] as string[] }
  const sources = origin==='users'
    ? [data.name,data.displayName,data.username]
    : [data.displayName,data.name,data.username]
  // Public views strip email-like legacy suffixes; do not copy private email
  // addresses into the reservation collection as plain text.
  const keys=[...new Set(sources.map(value=>usernameKey(typeof value==='string'?value.split('@')[0]:value)).filter(Boolean))]
  return {primary:keys[0]||'',keys}
}
