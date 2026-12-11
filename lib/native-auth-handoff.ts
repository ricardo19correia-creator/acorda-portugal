/** A short-lived, encrypted browser -> Android handoff.
 * The callback carries ciphertext, not credentials. The app alone retains
 * the private key and challenge. No server or Firestore writes are needed.
 */
const STORAGE_KEY = 'ap_native_auth_attempt_v2'
const MAX_AGE = 5 * 60 * 1000
const encoder = new TextEncoder()
const decoder = new TextDecoder()
type Pending = { state: string; key: JsonWebKey; target: string; createdAt: number }
type Credential = { idToken: string | null; accessToken: string | null }
type Envelope = { key: string; iv: string; ciphertext: string }

function encode(bytes: ArrayBuffer | Uint8Array): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function decode(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[\w-]+$/.test(value) || value.length > 32_768) throw new Error('Credencial inválida.')
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
}
export function validNativeState(value: unknown): value is string {
  return typeof value === 'string' && /^[\w-]{43}$/.test(value)
}
export async function beginNativeAuth(target: string, storage: Storage = localStorage) {
  const keys = await crypto.subtle.generateKey(
    { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true, ['encrypt', 'decrypt'],
  )
  const state = encode(crypto.getRandomValues(new Uint8Array(32)))
  const key = await crypto.subtle.exportKey('jwk', keys.privateKey)
  const publicKey = encode(await crypto.subtle.exportKey('spki', keys.publicKey))
  storage.setItem(STORAGE_KEY, JSON.stringify({ state, key, target, createdAt: Date.now() } satisfies Pending))
  return { state, publicKey }
}
function pending(state: string, storage: Storage): Pending {
  const raw = storage.getItem(STORAGE_KEY)
  if (!raw) throw new Error('Não existe um início de sessão em curso.')
  const record: Pending = JSON.parse(raw)
  if (!validNativeState(state) || state !== record.state) throw new Error('Pedido de autenticação inválido.')
  if (!Number.isFinite(record.createdAt) || Date.now() - record.createdAt > MAX_AGE || Date.now() < record.createdAt) {
    storage.removeItem(STORAGE_KEY)
    throw new Error('O pedido de autenticação expirou.')
  }
  return record
}
// Ignore replayed launch URLs from completed or expired OAuth attempts.
export function hasPendingNativeAuth(state: string): boolean {
  try { pending(state, localStorage); return true } catch { return false }
}
export async function encryptNativeCredential(state: string, publicKey: string, credential: Credential): Promise<string> {
  if (!validNativeState(state) || !publicKey || publicKey.length > 1000 || (!credential.idToken && !credential.accessToken)) throw new Error('Credencial Google indisponível.')
  const rsa = await crypto.subtle.importKey('spki', decode(publicKey), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt'])
  const aes = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(state) }, aes, encoder.encode(JSON.stringify(credential)))
  const key = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, rsa, await crypto.subtle.exportKey('raw', aes))
  return encode(encoder.encode(JSON.stringify({ key: encode(key), iv: encode(iv), ciphertext: encode(ciphertext) } satisfies Envelope)))
}
export async function openNativeCredential(state: string, payload: string, storage: Storage = localStorage) {
  const record = pending(state, storage)
  const envelope: Envelope = JSON.parse(decoder.decode(decode(payload)))
  const rsa = await crypto.subtle.importKey('jwk', record.key, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt'])
  const key = await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, rsa, decode(envelope.key))
  const aes = await crypto.subtle.importKey('raw', key, { name: 'AES-GCM' }, false, ['decrypt'])
  const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(envelope.iv), additionalData: encoder.encode(state) }, aes, decode(envelope.ciphertext))
  const credential: Credential = JSON.parse(decoder.decode(bytes))
  if ((!credential.idToken && !credential.accessToken) || (credential.idToken != null && typeof credential.idToken !== 'string') ||
      (credential.accessToken != null && typeof credential.accessToken !== 'string')) throw new Error('Credencial inválida.')
  // Recheck after asynchronous decryption; a newer login supersedes this one.
  pending(state, storage)
  return { credential, target: record.target }
}
export function finishNativeAuth(state: string, storage: Storage = localStorage) {
  try { pending(state, storage); storage.removeItem(STORAGE_KEY) } catch { /* leave newer login untouched */ }
}
