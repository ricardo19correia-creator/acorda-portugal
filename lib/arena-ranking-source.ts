import type { Firestore, Query, QuerySnapshot } from 'firebase-admin/firestore'
import { mapDocToRankingPlayer, type RankingPlayer } from '@/lib/rankings'
import { extractUserXp } from '@/lib/economy-helpers'
import { calculateLevelProgress } from '@/lib/progression'

type ArenaDoc = { id: string; data: () => Record<string, any> }
export const isArenaHuman = (uid: string, data: Record<string, any>) =>
  !/^(bot_|npc_|guest_)/i.test(uid) && !data.isNpc && !data.isBot && (!data.playerType || data.playerType === 'human')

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
      players.set(doc.id, { ...previous, xp, level: calculateLevelProgress(xp).currentLevel.level })
    } else {
      players.set(doc.id, mapDocToRankingPlayer(doc.id, { ...data, email: undefined }))
    }
  }
  return [...players.values()]
}

export async function readArenaRanking(db: Firestore, get: (query: Query) => Promise<QuerySnapshot> = query => query.get()) {
  const [publicProfiles, users, deleted] = await Promise.all([
    get(db.collection('publicProfiles').limit(300)),
    get(db.collection('users').limit(300)).catch(() => null),
    get(db.collection('deleted_accounts').limit(500)),
  ])
  return {
    players: mergeArenaRanking(publicProfiles.docs, users?.docs || [], deleted.docs.map(doc => doc.id)),
    partial: publicProfiles.size >= 300 || !users || users.size >= 300 || deleted.size >= 500,
  }
}
