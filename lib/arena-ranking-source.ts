import { createHash } from 'node:crypto'
import { lookupRegistrations, isRegistered } from '@/lib/account-registration'
import { getAdminApp } from '@/lib/firebase-admin'
import { getAuth, type UserRecord } from 'firebase-admin/auth'
import { FieldPath } from 'firebase-admin/firestore'
import { districtFor,normalName } from '@/lib/competition-core'
import type { Firestore, Query, QuerySnapshot } from 'firebase-admin/firestore'
import { mapDocToRankingPlayer, officialCompetitiveStats, type RankingPlayer } from '@/lib/rankings'
import { extractUserXp } from '@/lib/economy-helpers'
import { calculateLevelProgress } from '@/lib/progression'

type ArenaDoc = { id: string; data: () => Record<string, any> }
export const isArenaHuman = (uid: string, data: Record<string, any>) =>
  !/^(bot_|npc_|guest_)/i.test(uid) && !data.mergedIntoUid && !data.banned && !data.suspended && !data.isNpc && !data.isBot && (!data.playerType || data.playerType === 'human')

// Exactly the same eligible players and canonical XP feed the visible ranking and the award checks.
// Private user records take precedence for XP; deleted/automated accounts never appear.
export function mergeArenaRanking(publicDocs: ArenaDoc[], userDocs: ArenaDoc[], deletedIds: string[]): RankingPlayer[] {
  const deleted = new Set(deletedIds)
  const players = new Map<string, RankingPlayer>()
  for (const doc of publicDocs) {
    const data = doc.data()
    if (!deleted.has(doc.id) && isArenaHuman(doc.id, data)) players.set(doc.id, mapDocToRankingPlayer(doc.id, { ...data, email: undefined }))
  }
  for (const doc of userDocs) {
    const data = doc.data()
    if (deleted.has(doc.id) || !isArenaHuman(doc.id, data)) { players.delete(doc.id); continue }
    const previous = players.get(doc.id)
    if (previous) {
      const xp = extractUserXp(data)
      players.set(doc.id, { ...previous, xp, level: calculateLevelProgress(xp).currentLevel.level, district: districtFor(data.district || data.region || previous.district), region: districtFor(data.district || data.region || previous.district) })
    } else {
      players.set(doc.id, mapDocToRankingPlayer(doc.id, { ...data, email: undefined }))
    }
  }
  const clean=[...players.values()].map(p=>({...p,district:districtFor(p.district),region:districtFor(p.district)}))
  const names=new Map<string,number>()
  for(const p of clean)names.set(normalName(p.displayName),(names.get(normalName(p.displayName))||0)+1)
  return clean.map(p=>({ ...p,displayName:(names.get(normalName(p.displayName))||0)>1||normalName(p.displayName)==='jogador'?p.displayName+' · '+createHash('sha256').update(p.uid).digest('hex').slice(0,6).toUpperCase():p.displayName }))
}

// Page by document ID before filtering or sorting; a fixed Firestore limit
// otherwise silently drops legitimate new registrations.
async function readAllDocs(query: Query, get: (query: Query) => Promise<QuerySnapshot>) {
  const docs: QuerySnapshot['docs'] = []
  const ordered = query.orderBy(FieldPath.documentId()).limit(300)
  let page = await get(ordered)
  while (true) {
    docs.push(...page.docs)
    if (page.size < 300) return docs
    page = await get(ordered.startAfter(page.docs[page.docs.length - 1]))
  }
}

// Auth can already contain a genuine player even if an interrupted onboarding
// has not yet written either Firestore profile. Never invent XP or a district.
async function readRegisteredAuthUsers() {
  const auth = getAuth(getAdminApp())
  const records = new Map<string, UserRecord>()
  let token: string | undefined
  do {
    const page = await auth.listUsers(1000, token)
    for (const user of page.users) {
      if (!user.disabled && user.email && user.providerData.some(p => p.providerId === 'google.com' || p.providerId === 'password')) {
        records.set(user.uid, user)
      }
    }
    token = page.pageToken
  } while (token)
  return records
}

export async function readArenaRanking(db: Firestore, get: (query: Query) => Promise<QuerySnapshot> = query => query.get()) {
  const [publicProfiles, users, deleted, authUsers] = await Promise.all([
    readAllDocs(db.collection('publicProfiles'), get),
    readAllDocs(db.collection('users'), get),
    readAllDocs(db.collection('deleted_accounts'), get),
    readRegisteredAuthUsers().catch(() => null),
  ])
  const deletedIds = deleted.map(doc => doc.id)
  const deletedSet = new Set(deletedIds)
  const knownIds = new Set([...publicProfiles, ...users].map(doc => doc.id))
  const candidates = mergeArenaRanking(publicProfiles, users, deletedIds)
  let registered: RankingPlayer[]
  if (authUsers) {
    registered = candidates.filter(p => authUsers.has(p.uid))
    for (const [uid, account] of authUsers) {
      if (knownIds.has(uid) || deletedSet.has(uid) || !isArenaHuman(uid, {})) continue
      // Only public-safe fields. No email, wallet, invented location or Auth photo.
      const displayName = (account.displayName || '').trim().slice(0, 100) || 'Jogador'
      const suffix = createHash('sha256').update(uid).digest('hex').slice(0,6).toUpperCase()
      registered.push(mapDocToRankingPlayer(uid, {
        displayName: displayName + ' · ' + suffix, xp: 0, district: '', city: '', isNewWeekly: true,
      }))
    }
  } else {
    // Preserve the verified existing ranking if account enumeration is unavailable.
    // Mark it partial rather than falsely reporting a complete player list.
    const registrations = await lookupRegistrations(candidates.map(p => p.uid))
    registered = candidates.filter(p => isRegistered(registrations.get(p.uid)))
  }
  // Fetch exact server-only competition documents; missing document means no official ranked games.
  const official = new Map<string, Record<string, any>>()
  for (let i = 0; i < registered.length; i += 100) {
    const refs = registered.slice(i, i + 100).map(p => db.collection('competitionProfiles').doc(p.uid))
    const snapshots = await db.getAll(...refs)
    for (const snapshot of snapshots) if (snapshot.exists) official.set(snapshot.id, snapshot.data() || {})
  }
  return {
    players: registered.map(p => ({ ...p, ...officialCompetitiveStats(official.get(p.uid)) })),
    partial: !authUsers,
  }
}
