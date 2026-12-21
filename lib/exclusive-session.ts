import { VERIFIED_PRESENCE_COLLECTION } from '@/lib/presence-core'
/** Server-only exclusive account lease. The public session ID is NOT a credential. */
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { FieldValue } from 'firebase-admin/firestore'
import { DEFAULT_AVATAR, STARTER_AVATAR_ID, FREE_AVATAR_IDS } from '@/lib/avatars'
import { ECONOMY_CONFIG } from '@/src/data/economy'
import { verifyStrictPlayerIdentity, type VerifiedPlayerIdentity } from '@/lib/personal-avatar-auth'

export const SESSION_COOKIE = '__Host-ap-session'
export const SESSION_COLLECTION = 'playerSessions'
export const MAX_LOGIN_AGE_SECONDS = 300

export type SessionRecord = {
  sessionId: string
  secretHash: string
  recoveryHash?: string
  authTime: number
  isActive: boolean
  adminBlocked?: boolean
  verifiedProvider?: 'password' | 'google.com'
  createdAt: number
  deviceId: string
  platform: string
  deviceInfo: string
}

export function cookieSecret(request: Pick<Request, 'headers'>): string {
  const match = (request.headers.get('cookie') || '').split(';').map(s => s.trim()).find(s => s.startsWith(SESSION_COOKIE + '='))
  const value = match?.slice(SESSION_COOKIE.length + 1) || ''
  return /^[a-f0-9]{64}$/.test(value) ? value : ''
}
export function bearerToken(request: Pick<Request, 'headers'>): string {
  return request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1] || ''
}
function secretHash(secret: string) { return createHash('sha256').update(secret).digest('hex') }
export function ownsSession(record: SessionRecord | undefined | null, secret: string): boolean {
  if (!record?.isActive || !/^[a-f0-9]{64}$/.test(secret) || !/^[a-f0-9]{64}$/.test(record.secretHash)) return false
  return timingSafeEqual(Buffer.from(record.secretHash, 'hex'), Buffer.from(secretHash(secret), 'hex'))
}

// The recovery credential is independent of the cookie and the public device ID.
const validRecovery = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
export function ownsRecovery(record: SessionRecord | null, recovery: unknown, authTime: number): boolean {
  return !!record?.isActive && record.authTime === authTime && validRecovery(recovery) &&
    validRecovery(record.recoveryHash) &&
    timingSafeEqual(Buffer.from(record.recoveryHash, 'hex'), Buffer.from(secretHash(recovery), 'hex'))
}
// Only the one-off prelaunch cleanup marker is eligible for recovery.
// A real account deletion, ban, stale login or silent restore must never remove it.
export function canRecoverLaunchReset(marker: any, identity: VerifiedPlayerIdentity, action: 'claim' | 'restore' | 'status', now: number): boolean {
  if (marker?.reason !== 'launch-reset' || marker.status !== 'DELETED' || marker.uid !== identity.uid || action !== 'claim' || identity.anonymous || identity.emailVerified !== true || identity.firebase?.sign_in_provider !== 'google.com') return false
  const deletedMs = typeof marker.deletedAt?.toMillis === 'function' ? marker.deletedAt.toMillis() : NaN
  return Number.isFinite(deletedMs) && deletedMs > 0 && Number.isSafeInteger(identity.authTime) && identity.authTime <= now + 60 && now - identity.authTime <= MAX_LOGIN_AGE_SECONDS && identity.authTime > Math.floor(deletedMs / 1000)
}
type SessionDevice = {deviceId?: unknown; platform?: unknown; deviceInfo?: unknown; recovery?: unknown}
type SessionDecision = { status: 'reuse' | 'create' | 'conflict' }
export function decideSession(record: SessionRecord | null, secret: string, action: 'claim' | 'restore' | 'status', authTime: number, now: number): SessionDecision {
  if (ownsSession(record, secret)) return { status: 'reuse' }
  if (action === 'status') return { status: 'conflict' }
  if (action === 'restore') return {status: record ? 'conflict' : 'create'}
  // A stale login cannot take back the account after a more recent login.
  if (!Number.isSafeInteger(authTime) || authTime > now + 60 || now - authTime > MAX_LOGIN_AGE_SECONDS || (record && authTime <= record.authTime)) return {status:'conflict'}
  return { status: 'create' }
}

function verifiedProvider(identity: VerifiedPlayerIdentity): SessionRecord['verifiedProvider'] {
  const provider=identity.firebase?.sign_in_provider
  return provider==='password'||provider==='google.com'?provider:undefined
}
export function createSessionRecord(identity: VerifiedPlayerIdentity, device: SessionDevice, now = Date.now()) {
  const secret = randomBytes(32).toString('hex')
  const record: SessionRecord = {
    sessionId: randomBytes(18).toString('hex'), secretHash: secretHash(secret), authTime: identity.authTime,
    isActive: true, createdAt: now,
    ...(verifiedProvider(identity) ? {verifiedProvider:verifiedProvider(identity)} : {}),
    ...(validRecovery(device.recovery) ? {recoveryHash:secretHash(device.recovery)} : {}),
    deviceId: typeof device.deviceId === 'string' ? device.deviceId.slice(0,128) : '',
    platform: ['android_apk','mobile_web','desktop_web'].includes(String(device.platform)) ? String(device.platform) : 'desktop_web',
    deviceInfo: typeof device.deviceInfo === 'string' ? device.deviceInfo.slice(0,120) : 'Dispositivo',
  }
  return { record, secret }
}

export async function verifyPlayerSession(request: Request, suppliedToken?: string): Promise<VerifiedPlayerIdentity | null> {
  try {
    const secret = cookieSecret(request)
    const token = suppliedToken || bearerToken(request)
    // Reject a missing cookie before any database/identity lookup.
    if (!secret || !token) return null
    const identity = await verifyStrictPlayerIdentity(token)
    if (!identity || identity.anonymous) return null
    const db = getAdminFirestore()
    const [snap,profile,deleted] = await Promise.all([db.collection(SESSION_COLLECTION).doc(identity.uid).get(),db.collection('users').doc(identity.uid).get(),db.collection('deleted_accounts').doc(identity.uid).get()])
    if(!profile.exists||deleted.exists||snap.data()?.adminBlocked===true||profile.data()?.banned===true||profile.data()?.suspended===true)return null
    return ownsSession(snap.exists ? snap.data() as SessionRecord : null, secret) ? identity : null
  } catch { return null }
}

function publicMarker(record: SessionRecord, active = true) {
  return {
    exclusiveSessionId: active ? record.sessionId : 'closed:' + record.sessionId,
    activeSession: { sessionId: record.sessionId, deviceId: record.deviceId, platform: record.platform, deviceInfo: record.deviceInfo, createdAt: record.createdAt, isActive: active },
    currentSessionId: active ? record.sessionId : null,
    lastSessionUpdate: Date.now(),
  }
}

/** Provision only a genuinely missing player, inside the verified lease transaction.
 * Existing private/public profiles and deletion records are never reset.
 */
function privateAuthEmail(identity: VerifiedPlayerIdentity): string {
  const primary = identity.email?.trim()
  if (primary) return primary
  const linked = [...new Set((identity.providers || []).map(p => p.email?.trim()).filter(Boolean))]
  return linked.length === 1 ? linked[0] || '' : ''
}

function initialPlayerDocuments(identity: VerifiedPlayerIdentity, record: SessionRecord, usernamePending: boolean) {
  const name = usernamePending ? 'Novo jogador' : (identity.name || identity.email?.split('@')[0] || 'Jogador').trim().slice(0, 100) || 'Jogador'
  const avatar = DEFAULT_AVATAR.image
  const avatarId = STARTER_AVATAR_ID
  const titleId = 'tit_novico'
  const titleName = 'Noviço da Nação'
  const coins = ECONOMY_CONFIG.INITIAL_BONUS_COINS
  const stamp = FieldValue.serverTimestamp()
  const common = {
    uid: identity.uid, displayName: name, name, photoURL: avatar, avatar, avatarId,
    equippedAvatar: avatarId, district: '', city: '', level: 1, xp: 0,
    title: titleName, equippedTitle: titleName, equippedTitleId: titleId,
    equippedFrame: 'default', updatedAt: stamp,
  }
  return {
    private: {
      ...common, ...(usernamePending ? {usernamePending:true} : {}), email: privateAuthEmail(identity), districtLocked: false, cityLocked: false,
      representedDistrict: '', representedCity: '',
      coins, acordas: coins, euros: coins, moedas: coins,
      streak: 0, gamesPlayed: 0, wins: 0, losses: 0, draws: 0, questionsAnswered: 0,
      correctAnswers: 0, incorrectAnswers: 0, totalQuestions: 0, bestStreak: 0,
      unlockedFrames: ['default'], unlockedAvatars: [...FREE_AVATAR_IDS],
      unlockedAchievements: [], claimedAchievements: {}, badges: ['novico'],
      inventory: {avatars: [...FREE_AVATAR_IDS], arenas: ['arena_1'], titles: [titleId],
        taunts: ['pack_basico'], frames: ['default'],
        utilities: {fiftyFifty: 0, freezeTime: 0, publicVote: 0, hints: 0}},
      equipped: {avatar, avatarId, title: titleId, titleId, titleName, arena: 'arena_1', frameId: 'default'},
      consumables: {help5050: 0, freezeTime: 0, publicVote: 0, hints: 0},
      createdAt: stamp, ...publicMarker(record),
    },
    public: {...common, equipped: {avatar, avatarId, frameId: 'default', titleId, titleName}},
  }
}

/** All claim/restore races serialize on a single private document, never on a client flag. */
export async function openPlayerSession(identity: VerifiedPlayerIdentity, secret: string, action: 'claim' | 'restore' | 'status', device: SessionDevice) {
  const db = getAdminFirestore()
  const ref = db.collection(SESSION_COLLECTION).doc(identity.uid)
  const userRef = db.collection('users').doc(identity.uid)
  // A read-only heartbeat needs neither a transaction nor a commit. Always
  // check the private, authoritative lease; never trust a public ID or cache.
  if (action === 'status') {
    const [current,profile,deleted] = await Promise.all([ref.get(),userRef.get(),db.collection('deleted_accounts').doc(identity.uid).get()])
    if(!profile.exists||deleted.exists||current.data()?.adminBlocked===true||profile.data()?.banned===true||profile.data()?.suspended===true)return null
    const existing = current.exists ? current.data() as SessionRecord : null
    return ownsSession(existing, secret) ? {sessionId:existing!.sessionId,secret:null} : null
  }
  const deletedRef = db.collection('deleted_accounts').doc(identity.uid)
  return db.runTransaction(async (tx: any) => {
    const current = await tx.get(ref)
    const existing = current.exists ? current.data() as SessionRecord : null
    const decision = decideSession(existing, secret, action, identity.authTime, Math.floor(Date.now()/1000))
    // A cold WebView may keep Firebase and local storage but lose its cookie.
    // Only the active lease's independently enrolled secret + matching verified
    // Firebase authentication can recover it; never trust deviceId or sessionId.
    const recover = decision.status === 'conflict' && ownsRecovery(existing, device.recovery, identity.authTime)
    if (decision.status === 'conflict' && !recover) {
      const now = Math.floor(Date.now()/1000)
      const reason = action === 'restore' ? 'missing_session_proof' : !Number.isSafeInteger(identity.authTime) || identity.authTime > now + 60 ? 'invalid_auth_time' : now - identity.authTime > MAX_LOGIN_AGE_SECONDS ? 'authentication_not_recent' : existing && identity.authTime <= existing.authTime ? 'authentication_not_newer_than_lease' : 'session_conflict'
      console.warn('[SESSION] decision rejected:', action, reason)
      return null
    }
    const [user, deleted] = await Promise.all([tx.get(userRef), tx.get(deletedRef)])
    const publicRef = db.collection('publicProfiles').doc(identity.uid)
    // An existing public profile without its private counterpart may contain
    // prior progress: do not recreate or overwrite it as a new account.
    const orphanPublic = !user.exists && !deleted.exists ? await tx.get(publicRef) : null
    if (orphanPublic?.exists) {
      console.warn('[SESSION] Missing private profile with existing public history')
      throw new Error('PROFILE_RECOVERY_REQUIRED')
    }
    // Only new profiles read the registry configuration. Session polling is unchanged.
    const usernamePending = !user.exists && !deleted.exists
      && (await tx.get(db.collection('runtimeConfig').doc('usernames'))).data()?.enforce === true
    const provision = (record: SessionRecord) => {
      if (user.exists) return
      const initial = initialPlayerDocuments(identity, record, usernamePending)
      tx.set(userRef, initial.private)
      tx.set(publicRef, initial.public)
    }
    if (existing?.adminBlocked===true || user.data()?.banned===true || user.data()?.suspended===true) {
      console.warn('[SESSION] decision rejected:', action, 'account_blocked')
      return null
    }
    if (deleted.exists) {
      if (!user.exists || !canRecoverLaunchReset(deleted.data(), identity, action, Math.floor(Date.now()/1000))) {
        console.warn('[SESSION] decision rejected:', action, deleted.data()?.reason === 'launch-reset' ? 'launch_reset_not_eligible' : 'account_deleted_permanent')
        return null
      }
      // Remove only the obsolete launch-reset marker, in the same transaction
      // as the verified session claim. Never modify existing profile progress.
      tx.delete(deletedRef)
      console.info('[SESSION] obsolete launch-reset marker recovered')
    }
    // Sync only the private email from the already verified Firebase identity.
    // Never reset progress, expose email publicly or erase it when Auth has no address.
    const canonicalEmail = privateAuthEmail(identity)
    if (user.exists && canonicalEmail && user.data()?.email !== canonicalEmail) {
      tx.set(userRef, {email: canonicalEmail}, {merge:true})
    }
    if (recover) {
      const replacement = randomBytes(32).toString('hex')
      provision(existing!)
      tx.update(ref, {secretHash:secretHash(replacement), ...(verifiedProvider(identity)?{verifiedProvider:verifiedProvider(identity)}:{})})
      if (user.exists && user.data()?.exclusiveSessionId !== existing!.sessionId) tx.set(userRef, publicMarker(existing!), {merge:true})
      return {sessionId:existing!.sessionId,secret:replacement}
    }
    if (decision.status === 'reuse') {
      // Explicit sign-in on the existing browser does not evict its other tabs.
      const record = existing!
      provision(record)
      const patch: Partial<SessionRecord> = {}
      const provider=verifiedProvider(identity)
      if(provider && record.verifiedProvider!==provider)patch.verifiedProvider=provider
      if (identity.authTime > record.authTime) patch.authTime = identity.authTime
      // Enroll existing sessions during a successful cookie-authenticated restore.
      // An explicit new login may replace the recovery key; passive tabs cannot.
      if (validRecovery(device.recovery) && (!record.recoveryHash || action === 'claim')) patch.recoveryHash = secretHash(device.recovery)
      if (Object.keys(patch).length) tx.update(ref, patch)
      if (user.exists && user.data()?.exclusiveSessionId !== record.sessionId) tx.set(userRef, publicMarker(record), {merge:true})
      return { sessionId: record.sessionId, secret: null }
    }

    const created = createSessionRecord(identity, device)
    provision(created.record)
    tx.set(ref, created.record)
    if (user.exists) tx.set(userRef, { ...publicMarker(created.record), lastLoginAt: new Date().toISOString() }, {merge:true})
    // Old-device presence is no longer valid. The new session will heartbeat.
    tx.set(db.collection('publicPresence').doc(identity.uid), {userId:identity.uid,online:false,isOnline:false,currentGameId:null,exclusiveSessionId:created.record.sessionId,lastSeen:Date.now()}, {merge:true})
    tx.set(db.collection(VERIFIED_PRESENCE_COLLECTION).doc(identity.uid), {userId:identity.uid,sessionId:created.record.sessionId,online:false,isOnline:false,currentGameId:null,activity:'browsing',lastSeen:Date.now(),expiresAt:0})
    return { sessionId: created.record.sessionId, secret: created.secret }
  })
}

export async function closePlayerSession(identity: VerifiedPlayerIdentity, secret: string): Promise<boolean> {
  const db = getAdminFirestore()
  const ref = db.collection(SESSION_COLLECTION).doc(identity.uid)
  const userRef = db.collection('users').doc(identity.uid)
  return db.runTransaction(async (tx:any) => {
    const current = await tx.get(ref)
    const record = current.exists ? current.data() as SessionRecord : null
    if (!ownsSession(record, secret)) return false
    const user = await tx.get(userRef)
    // Keep a tombstone: a displaced device is NEVER allowed to bootstrap again.
    tx.update(ref, {isActive:false,closedAt:Date.now()})
    if (user.exists) tx.set(userRef, publicMarker(record!, false), {merge:true})
    tx.set(db.collection('publicPresence').doc(identity.uid), {online:false,isOnline:false,currentGameId:null,lastSeen:Date.now()}, {merge:true})
    tx.set(db.collection(VERIFIED_PRESENCE_COLLECTION).doc(identity.uid), {userId:identity.uid,sessionId:record!.sessionId,online:false,isOnline:false,currentGameId:null,activity:'browsing',lastSeen:Date.now(),expiresAt:0})
    return true
  })
}
