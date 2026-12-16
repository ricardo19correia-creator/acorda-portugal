import { randomBytes } from 'node:crypto'
import type { Firestore, Transaction, DocumentSnapshot } from 'firebase-admin/firestore'
import { districtFor } from './competition-core'
import type { GhostProfile } from './duel-ghost-pilot'
import { DEFAULT_AVATAR, FREE_AVATAR_IDS, STARTER_AVATAR_ID } from './avatars'
import { getCanonicalBalancePayload } from './economy-helpers'

import { GHOST_POOL_SIZE, PRESET_RIVALS, canJoinGhost, ghostOnShift } from './duel-ghost-availability'

export const GHOST_TEST_PROJECT = 'demo-acorda-rivais'
export const GHOST_FALLBACK_MS = 15_000
const rivals = (db: Firestore) => db.collection('competitionGhostRegistry')
const profiles = (db: Firestore) => db.collection('competitionProfiles')
const users = (db: Firestore) => db.collection('users')
const publicProfiles = (db: Firestore) => db.collection('publicProfiles')
const states = new Set(['active', 'paused', 'retired'])
const skills = new Set(['easy', 'normal', 'hard'])
export type StagedGhost = GhostProfile & { slot?: number; roomId?: string; lastAssignedAt?: number }
export type GhostAssignment = { ghost: GhostProfile; seed: string }

export function ghostsEnabled() {
  return process.env.NODE_ENV === 'development' && process.env.ACORDA_GHOST_TEST === '1' && process.env.FIREBASE_PROJECT_ID === GHOST_TEST_PROJECT &&
    /^(127\.0\.0\.1|localhost):[1-9][0-9]{0,4}$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')
}
export function ghostsAdminEnabled() {
  return ghostsEnabled() &&
    /^(127\.0\.0\.1|localhost):[1-9][0-9]{0,4}$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST || '')
}
export const assignmentRef = (db: Firestore, id: string) => db.collection('competitionGhostAssignments').doc(id)

function requireTest() {
  if (!ghostsEnabled()) throw new Error('Piloto disponível apenas no emulador.')
}

function slotOf(ghost: StagedGhost) {
  return Number.isInteger(ghost.slot) && ghost.slot!>=0 && ghost.slot!<GHOST_POOL_SIZE ? ghost.slot! : 0
}

function occupancy(room: DocumentSnapshot | null, now: number) {
  const match=room?.data()
  return {
    roomActive: !!match && !['finished','cancelled'].includes(match.state) && now-Number(match.createdAt)<=20*60_000,
    finishedAt: typeof match?.ghostEndedAt==='number' ? match.ghostEndedAt : undefined,
  }
}

export async function listStagedGhosts(db: Firestore, now = Date.now()) {
  requireTest()
  const snapshots = await rivals(db).limit(GHOST_POOL_SIZE).get()
  return Promise.all(snapshots.docs.map(async d => {
    const ghost=d.data() as StagedGhost
    const { identity, state, skill, roomId }=ghost
    const room=roomId ? await db.collection('competitionMatches').doc(roomId).get() : null
    const use=occupancy(room,now)
    const availability=state!=='retired' && use.roomActive ? 'playing' :
      canJoinGhost({uid:identity.uid,slot:slotOf(ghost),state,...use},now) ? 'available' : 'offline'
    return { identity, state, skill, availability }
  }))
}

export async function availableStagedGhosts(db: Firestore, now = Date.now()) {
  return (await listStagedGhosts(db,now)).filter(r=>r.availability==='available').length
}

export async function publiclyOnlineRivals(db: Firestore, now = Date.now()) {
  const roster=await listStagedGhosts(db,now)
  return roster.flatMap(({identity,state,availability}) =>
    state!=='retired' && (availability==='available'||availability==='playing')
      ? [{name:identity.displayName,district:identity.district,status:availability}]
      : [])
}

function writeGhost(db: Firestore, tx: Transaction, ownerUid: string, input: { name: string; district: string; skill: GhostProfile['skill'] }, slot: number) {
  const id=randomBytes(16).toString('hex')
  const displayName=input.name
  const nameKey=displayName.normalize('NFKC').toLocaleLowerCase('pt-PT')
  const now=Date.now()
  const identity = { uid: id, displayName, district: input.district, level: 1, photoURL: DEFAULT_AVATAR.image }
  const ghost: StagedGhost = { identity, state: 'paused', skill: input.skill, slot }
  const publicProfile = { uid: id, username: displayName, usernameLower: nameKey, displayName, district:input.district,
    photoURL: identity.photoURL, avatar: identity.photoURL, avatarId: STARTER_AVATAR_ID,
    equipped: { avatar: identity.photoURL, avatarId: STARTER_AVATAR_ID, frameId: 'default', titleId: 'tit_novico' },
    xp: 0, level: 1, competitionRating: 1000, createdAt: now, updatedAt: now }
  tx.create(rivals(db).doc(id), { ...ghost, nameKey, createdAt: now })
  tx.create(users(db).doc(id), { ...publicProfile, ...getCanonicalBalancePayload(0), inventory: {
    avatars: [...FREE_AVATAR_IDS], arenas: ['arena_1'], titles: ['tit_novico'], taunts: ['pack_basico'], frames: ['default'],
    utilities: { fiftyFifty: 0, freezeTime: 0, publicVote: 0, hints: 0 },
  }, unlockedAchievements: [], claimedAchievements: {}, stats: { totalXp: 0 }, answeredQuestionIds: [] })
  tx.create(publicProfiles(db).doc(id), publicProfile)
  tx.create(profiles(db).doc(id), { uid: id, name: displayName, district:input.district, rating: 1000, wins: 0, games: 0, ghostRetired: false })
  tx.create(db.collection('competitionGhostAudit').doc(), { actor: ownerUid, target: id, action: 'create', at: now })
  return ghost
}

export async function changeStagedGhost(db: Firestore, ownerUid: string, input: unknown) {
  requireTest()
  if (!ownerUid || !input || typeof input !== 'object') throw new Error('Operação inválida.')
  const body = input as Record<string, unknown>
  return db.runTransaction(async tx => {
    if (body.action === 'seedRoster' || body.action === 'create') {
      const existing = await tx.get(rivals(db).limit(GHOST_POOL_SIZE))
      const names=new Set(existing.docs.map(d=>d.data().nameKey))
      const usedSlots=new Set(existing.docs.map(d=>slotOf(d.data() as StagedGhost)))
      const availableSlots=Array.from({length:GHOST_POOL_SIZE},(_,i)=>i).filter(i=>!usedSlots.has(i))
      const capacity=GHOST_POOL_SIZE-existing.size
      const occupied=(nameKey:string)=>users(db).where('usernameLower','==',nameKey).limit(1)
      if(body.action==='seedRoster') {
        if(!capacity)return []
        const options=await Promise.all(PRESET_RIVALS.filter(p=>!names.has(p.name.toLocaleLowerCase('pt-PT'))).map(async p=>
          ({p,free:(await tx.get(occupied(p.name.toLocaleLowerCase('pt-PT')))).empty})))
        const chosen=options.filter(p=>p.free).slice(0,capacity)
        if(chosen.length!==capacity)throw new Error('Já existe um jogador com um dos nomes do grupo.')
        return chosen.map(({p},i)=>writeGhost(db,tx,ownerUid,p,availableSlots[i]!))
      }
      const displayName = typeof body.name === 'string' ? body.name.trim().replace(/\s+/gu, ' ') : ''
      const nameKey = displayName.normalize('NFKC').toLocaleLowerCase('pt-PT')
      const district = districtFor(body.district)
      const skill = body.skill
      if (displayName.length < 3 || displayName.length > 32 || !/^[\p{L}\p{M}\p{N} _.-]+$/u.test(displayName) ||
          !district || typeof skill !== 'string' || !skills.has(skill)) throw new Error('Nome, distrito ou dificuldade inválidos.')
      if (!capacity) throw new Error('Limite de 12 rivais neste piloto.')
      if (names.has(nameKey) || !(await tx.get(occupied(nameKey))).empty) throw new Error('Já existe um jogador com esse nome.')
      return writeGhost(db,tx,ownerUid,{ name:displayName,district,skill:skill as GhostProfile['skill'] },availableSlots[0]!)
    }
    const uid = body.uid
    const state = body.state
    if (body.action !== 'setState' || typeof uid !== 'string' || !/^[0-9a-f]{32}$/.test(uid) ||
        typeof state !== 'string' || !states.has(state)) throw new Error('Operação inválida.')
    const ref = rivals(db).doc(uid)
    const snapshot = await tx.get(ref)
    if (!snapshot.exists) throw new Error('Rival não encontrado.')
    const ghost = snapshot.data() as StagedGhost
    if (ghost.state === state) return { ...ghost, state: ghost.state }
    // Hide retired avatars without deleting their history or anyone's receipts.
    tx.update(ref, { state })
    tx.update(profiles(db).doc(uid), { ghostRetired: state === 'retired' })
    tx.update(users(db).doc(uid), { suspended: state === 'retired' })
    tx.update(publicProfiles(db).doc(uid), { suspended: state === 'retired' })
    tx.create(db.collection('competitionGhostAudit').doc(), { actor: ownerUid, target: uid, action: 'setState',
      from: ghost.state, to: state, at: Date.now() })
    return { ...ghost, state }
  })
}

export async function chooseStagedGhost(tx: Transaction, db: Firestore, now: number) {
  requireTest()
  const active = await tx.get(rivals(db).where('state', '==', 'active').limit(GHOST_POOL_SIZE))
  const candidates = active.docs.sort((a,b) => (a.data().lastAssignedAt || 0) - (b.data().lastAssignedAt || 0))
  for (const snapshot of candidates) {
    const ghost = snapshot.data() as StagedGhost
    const slot=slotOf(ghost)
    if(!ghostOnShift(ghost.identity.uid,slot,now))continue
    const room=ghost.roomId?await tx.get(db.collection('competitionMatches').doc(ghost.roomId)):null
    if(!canJoinGhost({uid:ghost.identity.uid,slot,state:ghost.state,...occupancy(room,now)},now))continue
    const [user, cp] = await Promise.all([tx.get(users(db).doc(snapshot.id)), tx.get(profiles(db).doc(snapshot.id))])
    if (user.exists && cp.exists && !user.data()?.suspended) return { snapshot, ghost, user, cp }
  }
  return null
}
