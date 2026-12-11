import { createHash } from 'node:crypto'
import { lookupRegistrations, isRegistered } from '@/lib/account-registration'
import { districtFor,normalName } from '@/lib/competition-core'
import type { Firestore, Query, QuerySnapshot } from 'firebase-admin/firestore'
import { mapDocToRankingPlayer, officialCompetitiveStats, type RankingPlayer } from '@/lib/rankings'
import { extractUserXp } from '@/lib/economy-helpers'
import { calculateLevelProgress } from '@/lib/progression'

type ArenaDoc = { id: string; data: () => Record<string, any> }
export const isArenaHuman = (uid: string, data: Record<string, any>) =>
  !/^(bot_|npc_|guest_)/i.test(uid) && !data.mergedIntoUid && !data.isNpc && !data.isBot && (!data.playerType || data.playerType === 'human')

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

export async function readArenaRanking(db: Firestore, get: (query: Query) => Promise<QuerySnapshot> = query => query.get()) {
  const [publicProfiles, users, deleted] = await Promise.all([
    get(db.collection('publicProfiles').limit(300)),
    get(db.collection('users').limit(300)).catch(() => null),
    get(db.collection('deleted_accounts').limit(500)),
  ])
  const candidates=mergeArenaRanking(publicProfiles.docs, users?.docs || [], deleted.docs.map(doc => doc.id))
  const registrations=await lookupRegistrations(candidates.map(p=>p.uid))
  const registered = candidates.filter(p=>isRegistered(registrations.get(p.uid)))
  // Fetch exact server-only competition documents; missing document means no official ranked games.
  const official = new Map<string, Record<string, any>>()
  for (let i = 0; i < registered.length; i += 100) {
    const refs = registered.slice(i, i + 100).map(p => db.collection('competitionProfiles').doc(p.uid))
    const snapshots = await db.getAll(...refs)
    for (const snapshot of snapshots) if (snapshot.exists) official.set(snapshot.id, snapshot.data() || {})
  }
  return {
    players: registered.map(p => ({ ...p, ...officialCompetitiveStats(official.get(p.uid)) })),
    partial: publicProfiles.size >= 300 || !users || users.size >= 300 || deleted.size >= 500,
  }
}
