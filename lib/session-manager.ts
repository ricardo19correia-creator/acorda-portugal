'use client'

import { PRESENCE_SESSION_ENDED } from '@/lib/presence-core'
import { auth } from '@/lib/firebase'
import { sessionConfirmationRemaining } from '@/lib/session-recovery'
import { GoogleAuthProvider, reauthenticateWithCredential, signInWithCredential, type OAuthCredential, type AuthCredential, type User, type UserCredential } from 'firebase/auth'

export const ACTIVE_SESSION_STORAGE_KEY = 'ap_active_session_id'
export const LEGACY_SESSION_STORAGE_KEY = 'active_session_id'
export const DEVICE_ID_STORAGE_KEY = 'ap_device_id'
const RECOVERY_STORAGE_PREFIX = 'ap_device_recovery_v1:'
export const SESSION_CONFLICT_MESSAGE_KEY = 'ap_session_conflict_message'

export type PlatformType = 'android_apk' | 'mobile_web' | 'desktop_web'

export interface ActiveSessionData {
  sessionId: string
  deviceId: string
  platform: PlatformType
  deviceInfo: string
  createdAt: any
  lastSeen: any
  isActive: boolean
}

// Flag em memória para interromper imediatamente timers e chamadas quando a sessão for terminada
let sessionTerminatedInMemory = false
let verifiedSession: { uid: string; id: string; confirmedAt: number } | null = null
let statusFlight: { uid:string; id:string; promise:Promise<SessionResult> } | null = null
let interactiveLogin: Promise<void> | null = null
let sessionGeneration = 0

export function isSessionTerminated(): boolean {
  return sessionTerminatedInMemory
}

export function markSessionTerminated(): void {
  sessionGeneration++
  sessionTerminatedInMemory = true
  forgetVerifiedSession()
}

export function resetSessionTerminated(): void {
  sessionTerminatedInMemory = false
}

// A cryptographically random, account-scoped recovery credential is saved
// before claiming/restoring. It is not a Firebase token or a public session ID,
// and is accepted only at the server's restore endpoint with verified identity.
function deviceRecovery(uid: string, create = true): string | undefined {
  try {
    const key = RECOVERY_STORAGE_PREFIX + uid
    const saved = localStorage.getItem(key)
    if (saved && /^[a-f0-9]{64}$/.test(saved)) return saved
    if (!create) return undefined
    const secret = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('')
    localStorage.setItem(key, secret)
    return localStorage.getItem(key) === secret ? secret : undefined
  } catch { return undefined }
}
function clearDeviceRecovery(uid: string | undefined) {
  if (uid) try { localStorage.removeItem(RECOVERY_STORAGE_PREFIX + uid) } catch {}
}

/**
 * Obtém ou gera um identificador persistente e único para o dispositivo/navegador atual
 */
export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server_device'
  try {
    let deviceId = localStorage.getItem(DEVICE_ID_STORAGE_KEY)
    if (!deviceId || deviceId.trim() === '') {
      deviceId = typeof crypto !== 'undefined' && crypto.randomUUID
        ? `dev_${crypto.randomUUID()}`
        : `dev_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, deviceId)
    }
    return deviceId
  } catch {
    return 'fallback_device'
  }
}

/**
 * Deteta a plataforma do dispositivo e descrição do ambiente
 */
export function getDeviceInfo(): { platform: PlatformType; deviceInfo: string } {
  if (typeof window === 'undefined') {
    return { platform: 'desktop_web', deviceInfo: 'Servidor / SSR' }
  }

  const isCapacitor =
    Boolean((window as any).Capacitor?.isNativePlatform?.()) ||
    (window as any).Capacitor?.platform === 'android' ||
    navigator.userAgent.includes('Capacitor') ||
    window.location.protocol === 'capacitor:'

  const isMobile = /android|iphone|ipad|ipod|blackberry|iemobile|opera mini|mobile/i.test(navigator.userAgent)

  let platform: PlatformType = 'desktop_web'
  if (isCapacitor) {
    platform = 'android_apk'
  } else if (isMobile) {
    platform = 'mobile_web'
  }

  const ua = navigator.userAgent || ''
  let browser = 'Browser'
  if (ua.includes('Chrome') && !ua.includes('Edg')) browser = 'Chrome'
  else if (ua.includes('Safari') && !ua.includes('Chrome')) browser = 'Safari'
  else if (ua.includes('Firefox')) browser = 'Firefox'
  else if (ua.includes('Edg')) browser = 'Edge'

  let os = 'Dispositivo'
  if (ua.includes('Windows')) os = 'Windows'
  else if (ua.includes('Android')) os = 'Android'
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS'
  else if (ua.includes('Macintosh')) os = 'macOS'
  else if (ua.includes('Linux')) os = 'Linux'

  const deviceInfo = isCapacitor
    ? `App Android (APK) · ${os}`
    : `${browser} · ${os}`

  return { platform, deviceInfo }
}

/**
 * Gera um ID único e aleatório de sessão
 */
export function generateNewSessionId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `sess_${Date.now()}_${crypto.randomUUID()}`
  }
  return `sess_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`
}

/**
 * Obtém o ID da sessão ativa neste navegador / aba
 */
export function getLocalSessionId(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return (
      sessionStorage.getItem(ACTIVE_SESSION_STORAGE_KEY) ||
      localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY) ||
      sessionStorage.getItem(LEGACY_SESSION_STORAGE_KEY) ||
      localStorage.getItem(LEGACY_SESSION_STORAGE_KEY) ||
      null
    )
  } catch {
    return null
  }
}

/**
 * Define o ID da sessão local tanto em sessionStorage como em localStorage
 */
export function setLocalSessionId(sessionId: string): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, sessionId)
    localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, sessionId)
    // Manter chave legada sincronizada
    sessionStorage.setItem(LEGACY_SESSION_STORAGE_KEY, sessionId)
    localStorage.setItem(LEGACY_SESSION_STORAGE_KEY, sessionId)
  } catch {}
}

/**
 * Limpa o ID da sessão local
 */
export function clearLocalSession(): void {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY)
    localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY)
    sessionStorage.removeItem(LEGACY_SESSION_STORAGE_KEY)
    localStorage.removeItem(LEGACY_SESSION_STORAGE_KEY)
  } catch {}
}


export type SessionResult = 'active' | 'conflict' | 'unavailable'
export function isVerifiedSession(uid?: string | null): boolean {
  return !!uid && !sessionTerminatedInMemory && verifiedSession?.uid === uid && auth.currentUser?.uid === uid
}
export function getVerifiedSessionId(uid?: string | null): string | null {
  return isVerifiedSession(uid) ? verifiedSession!.id : null
}
export function getSessionConfirmedAt(uid?:string|null):number {
  return isVerifiedSession(uid) ? verifiedSession!.confirmedAt : 0
}
export function forgetVerifiedSession() {
  const prior = verifiedSession
  verifiedSession = null
  statusFlight = null
  if (prior && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PRESENCE_SESSION_ENDED, {detail:prior}))
}

// Bound the token refresh as well as the HTTP call; a stuck mobile Firebase
// refresh must not leave the recovery button or background poll locked forever.
function beforeAbort<T>(promise:Promise<T>,signal:AbortSignal):Promise<T> {
  return new Promise((resolve,reject)=>{
    if(signal.aborted){reject(new Error('SESSION_TIMEOUT'));return}
    const abort=()=>reject(new Error('SESSION_TIMEOUT'))
    signal.addEventListener('abort',abort,{once:true})
    promise.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort))
  })
}
async function requestSession(user: User, action: 'claim' | 'restore' | 'status' | 'logout'): Promise<SessionResult> {
  const generation = sessionGeneration
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12000)
  try {
    if (auth.currentUser?.uid !== user.uid) return 'conflict'
    for(let attempt=0;attempt<2;attempt++){
      const token = await beforeAbort(user.getIdToken(action==='claim'||attempt===1),controller.signal)
      if (auth.currentUser?.uid !== user.uid) return 'conflict'
      const result = await fetch('/api/session', {
        method:'POST', credentials:'same-origin', cache:'no-store',
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
        body:JSON.stringify({action,deviceId:getOrCreateDeviceId(),...getDeviceInfo(),...((action==='claim'||action==='restore')?{recovery:deviceRecovery(user.uid)}:{})}),
        signal:controller.signal,
      })
      if (generation !== sessionGeneration) return 'unavailable'
      if (auth.currentUser?.uid !== user.uid) return 'conflict'
      // A server-confirmed handoff is immediate. A 401 can be an expired ID
      // token: refresh once rather than log a legitimate player out.
      if(result.status===409)return 'conflict'
      if(result.status===401&&attempt===0&&action!=='logout')continue
      if(result.status===401)return 'conflict'
      if(!result.ok)return 'unavailable'
      const data=await beforeAbort(result.json(),controller.signal)
      if(generation!==sessionGeneration)return 'unavailable'
      if(auth.currentUser?.uid!==user.uid)return 'conflict'
      if(action==='logout')return data.ok&&data.closed?'active':'conflict'
      if(!data.ok||typeof data.sessionId!=='string')return 'unavailable'
      if(sessionTerminatedInMemory&&action!=='claim')return 'conflict'
      verifiedSession={uid:user.uid,id:data.sessionId,confirmedAt:Date.now()}
      setLocalSessionId(data.sessionId)
      return 'active'
    }
    return 'unavailable'
  } catch (error) {
    if (generation !== sessionGeneration) return 'unavailable'
    const code=(error as {code?:string})?.code
    if(code&&['auth/user-disabled','auth/user-token-expired','auth/invalid-user-token','auth/user-not-found'].includes(code))return 'conflict'
    return 'unavailable'
  } finally {clearTimeout(timeout)}
}

/** Login initiation is registered BEFORE Firebase emits onAuthStateChanged. */
export async function withExclusiveLogin(login: () => Promise<UserCredential>, googleCredential?: AuthCredential): Promise<UserCredential> {
  if (interactiveLogin) throw new Error('Já existe um início de sessão em curso.')
  let done!: () => void
  const flight = new Promise<void>(resolve => { done = resolve })
  interactiveLogin = flight
  // Invalidate in-flight checks from the preceding login before OAuth changes identity.
  sessionGeneration++
  try {
    const credential = await login()
    return await registerGoogleUserSession(credential, googleCredential)
  } finally {
    if (interactiveLogin === flight) interactiveLogin = null
    done()
  }
}

export async function registerUserSession(user: User): Promise<string> {
  if (user.isAnonymous) return ''
  sessionGeneration++
  resetSessionTerminated()
  const generation = sessionGeneration
  let result = await requestSession(user, 'claim')
  // An HTTP timeout may happen after the transaction committed. Retrying
  // with the same device recovery credential safely retrieves that lease.
  for (const delay of [400, 1000]) {
    if (result !== 'unavailable' || generation !== sessionGeneration || auth.currentUser?.uid !== user.uid) break
    await new Promise(resolve => setTimeout(resolve, delay))
    if (generation !== sessionGeneration || auth.currentUser?.uid !== user.uid) break
    result = await requestSession(user, 'claim')
  }
  if (result !== 'active') throw Object.assign(new Error(result === 'conflict' ? 'Inicia sessão novamente para confirmar este dispositivo.' : 'Não foi possível ativar a sessão. Verifica a ligação.'), {code:result === 'conflict' ? 'SESSION_CLAIM_CONFLICT' : 'SESSION_CLAIM_UNAVAILABLE'})
  // A fresh, server-approved claim supersedes stale local deletion flags.
  // The server checks the authoritative deletion record before issuing a lease.
  try {
    localStorage.removeItem('account_deleted_' + user.uid)
    localStorage.removeItem('account_deleted')
    sessionStorage.removeItem('account_deleted')
  } catch {}
  return getVerifiedSessionId(user.uid) || ''
}

// Firebase auth_time has one-second precision. A fresh Google login may
// otherwise collide with an earlier lease issued in the same second. Never
// relax the server's monotonic auth_time or recover a displaced device using
// a stale Firebase token: reauthenticate with the actual Google credential.
export async function registerGoogleUserSession(result: UserCredential, suppliedCredential?: AuthCredential): Promise<UserCredential> {
  try { await registerUserSession(result.user); return result } catch (error) {
    if ((error as {code?: string})?.code !== 'SESSION_CLAIM_CONFLICT') throw error
    const google = suppliedCredential || GoogleAuthProvider.credentialFromResult(result)
    if (!google || google.providerId !== 'google.com' || auth.currentUser?.uid !== result.user.uid) throw error
    // Only the server can determine whether a previous founder migration is
    // eligible for verified Google provider recovery. Ordinary players never
    // change their identity or moderation state through this endpoint.
    const googleIdToken=(google as OAuthCredential).idToken
    const googleAccessToken=(google as OAuthCredential).accessToken
    if (googleIdToken || googleAccessToken) {
      let recovery: Response | undefined
      try {
        recovery=await fetch('/api/session/founder-recovery',{
          method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await result.user.getIdToken()},
          body:JSON.stringify({googleIdToken,googleAccessToken}),cache:'no-store',signal:AbortSignal.timeout(30000),
        })
      } catch { /* ordinary conflict handling remains available */ }
      if(recovery?.ok){
        const repaired=await recovery.json()
        if(repaired.ok&&typeof repaired.targetUid==='string'&&auth.currentUser?.uid===result.user.uid){
          const canonical=await signInWithCredential(auth,google)
          if(canonical.user.uid!==repaired.targetUid)throw error
          await registerUserSession(canonical.user)
          return canonical
        }
      }
    }
    await new Promise(resolve => setTimeout(resolve, 1100))
    const current = auth.currentUser
    if (!current || current.uid !== result.user.uid) throw error
    const fresh = await reauthenticateWithCredential(current, google)
    if (fresh.user.uid !== result.user.uid || auth.currentUser?.uid !== result.user.uid) throw error
    await fresh.user.getIdToken(true)
    await registerUserSession(fresh.user)
    return fresh
  }
}

export async function restoreUserSession(user: User): Promise<SessionResult> {
  if (interactiveLogin) await interactiveLogin
  if (auth.currentUser?.uid !== user.uid || user.isAnonymous) return 'conflict'
  // An interactive login has already obtained a server-issued lease. Do not
  // immediately duplicate that request or put a verified session into recovery.
  if (sessionConfirmationRemaining(getSessionConfirmedAt(user.uid)) > 0) return 'active'
  resetSessionTerminated()
  const generation = sessionGeneration
  const result = await requestSession(user, 'restore')
  if (interactiveLogin) await interactiveLogin
  if (auth.currentUser?.uid !== user.uid || isSessionTerminated()) return 'conflict'
  if (sessionConfirmationRemaining(getSessionConfirmedAt(user.uid)) > 0) return 'active'
  if (generation !== sessionGeneration) return 'unavailable'
  if (result !== 'conflict') return result
  await new Promise(resolve => setTimeout(resolve, 350))
  if (interactiveLogin) await interactiveLogin
  if (auth.currentUser?.uid !== user.uid || isSessionTerminated()) return 'conflict'
  if (sessionConfirmationRemaining(getSessionConfirmedAt(user.uid)) > 0) return 'active'
  if (generation !== sessionGeneration) return 'unavailable'
  return requestSession(user, 'restore')
}

export async function checkUserSession(user: User): Promise<SessionResult> {
  if (interactiveLogin) {
    await interactiveLogin
    if (sessionConfirmationRemaining(getSessionConfirmedAt(user.uid)) > 0) return 'active'
    return 'unavailable'
  }
  if (!isVerifiedSession(user.uid)) return 'conflict'
  const generation = sessionGeneration
  const id=getVerifiedSessionId(user.uid)!
  if(statusFlight?.uid===user.uid&&statusFlight.id===id)return statusFlight.promise
  // If a WebView lost its cookie while suspended, recover the SAME lease.
  // A displaced device's recovery secret will no longer match on the server.
  const promise = requestSession(user,'status').then(result =>
    generation !== sessionGeneration ? 'unavailable' :
    result === 'conflict' && deviceRecovery(user.uid, false) && !isSessionTerminated()
      ? requestSession(user,'restore') : result)
  const flight={uid:user.uid,id,promise}
  statusFlight=flight
  try {
    const result = await flight.promise
    return generation === sessionGeneration ? result : 'unavailable'
  } finally { if(statusFlight===flight)statusFlight=null }
}

export async function releaseUserSession(user: User): Promise<boolean> {
  // Stop pending heartbeats and suppress local presence BEFORE requesting logout.
  markSessionTerminated()
  const result = await requestSession(user, 'logout')
  clearLocalSession()
  clearDeviceRecovery(user.uid)
  return result === 'active'
}

export function isSessionValid(userData: any): boolean {
  const id = getVerifiedSessionId(auth.currentUser?.uid)
  return !!id && userData?.exclusiveSessionId === id && userData?.activeSession?.isActive !== false
}
export async function validateSessionWithServer(userId: string): Promise<boolean> {
  const user = auth.currentUser
  return !!user && user.uid === userId && (await checkUserSession(user)) === 'active'
}

/** Local-only revocation. Never release or mark the NEW device offline. */
export async function terminateLocalSession(reason = 'Não foi possível confirmar a sessão deste dispositivo. Inicia sessão novamente.'): Promise<void> {
  markSessionTerminated()
  clearDeviceRecovery(auth.currentUser?.uid)
  clearLocalSession()
  try { sessionStorage.setItem(SESSION_CONFLICT_MESSAGE_KEY, reason) } catch {}
  try {
    const { signOut } = await import('firebase/auth')
    if (auth.currentUser) await signOut(auth)
  } catch {}
  if (typeof window !== 'undefined') window.location.replace('/entrar?session=changed')
}
