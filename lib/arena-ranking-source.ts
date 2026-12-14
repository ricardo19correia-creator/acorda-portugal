import { createHash } from 'node:crypto'
import { lookupRegistrations, isRegistered } from '@/lib/account-registration'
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
  const publicById = new Map(publicDocs.map(doc => [doc.id, doc.data()]))
  // A real player must have a private profile. Public mirrors and Auth-only
  // accounts cannot manufacture a ranking entry or claim a podium position.
  for (const doc of userDocs) {
    const data = doc.data()
    if (deleted.has(doc.id) || !isArenaHuman(doc.id, data)) continue
    const mirror = publicById.get(doc.id) || {}
    const xp = extractUserXp(data)
    const player = mapDocToRankingPlayer(doc.id, {
      ...mirror, ...data, email: undefined,
      district: data.district || data.region || mirror.district || mirror.region || '',
    })
    players.set(doc.id, { ...player, xp, level: calculateLevelProgress(xp).currentLevel.level })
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

export async function readArenaRanking(db: Firestore, get: (query: Query) => Promise<QuerySnapshot> = query => query.get()) {
  const [publicProfiles, users, deleted] = await Promise.all([
    readAllDocs(db.collection('publicProfiles'), get),
    readAllDocs(db.collection('users'), get),
    readAllDocs(db.collection('deleted_accounts'), get),
  ])
  const candidates = mergeArenaRanking(publicProfiles, users, deleted.map(doc => doc.id))
  // Check these exact UIDs with Firebase, rather than relying on enumeration
  // of unrelated Auth accounts. A failed verification must not publish
  // an invented or silently incomplete championship.
  const registrations = await lookupRegistrations(candidates.map(p => p.uid))
  const registered = candidates.filter(p => isRegistered(registrations.get(p.uid)))
  // Fetch exact server-only competition documents; missing document means no official ranked games.
  const official = new Map<string, Record<string, any>>()
  for (let i = 0; i < registered.length; i += 100) {
    const refs = registered.slice(i, i + 100).map(p => db.collection('competitionProfiles').doc(p.uid))
    const snapshots = await db.getAll(...refs)
    for (const snapshot of snapshots) if (snapshot.exists) official.set(snapshot.id, snapshot.data() || {})
  }
  return {
    players: registered.map(p => ({ ...p, ...officialCompetitiveStats(official.get(p.uid)) })),
    partial: false,
  }
}
