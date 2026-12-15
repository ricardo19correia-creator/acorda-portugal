import { createHash } from 'node:crypto'
import { lookupRegistrations, isRegistered, registrationOf } from '@/lib/account-registration'
import { getAdminApp, getAdminCredentials } from '@/lib/firebase-admin'
import { FieldPath } from 'firebase-admin/firestore'
import { districtFor,normalName } from '@/lib/competition-core'
import type { Firestore, Query, QuerySnapshot } from 'firebase-admin/firestore'
import { mapDocToRankingPlayer, officialCompetitiveStats, type RankingPlayer } from '@/lib/rankings'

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
    // The private UID record is canonical for every field, not just XP.
    // A stale public mirror must never override the real player's identity,
    // city, cosmetics or match statistics.
    players.set(doc.id, mapDocToRankingPlayer(doc.id, { ...data, email: undefined }))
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
  // Use the official REST API, as lookupRegistrations does. Importing
  // firebase-admin/auth eagerly breaks this route on the production Node runtime
  // when its CommonJS dependency tries to require ESM-only jose.
  const credential = getAdminApp().options.credential
  if (!credential) throw new Error('Auth credentials unavailable')
  const { access_token } = await credential.getAccessToken()
  const { projectId } = getAdminCredentials()
  const records = new Map<string, { displayName: string; registered: boolean }>()
  const authStatusCounts: Record<string, number> = {}
  const seenTokens = new Set<string>()
  let token: string | undefined
  do {
    const url = new URL('https://identitytoolkit.googleapis.com/v1/projects/' + encodeURIComponent(projectId) + '/accounts:batchGet')
    url.searchParams.set('maxResults', '1000')
    url.searchParams.set('fields', 'nextPageToken,users(localId,displayName,email,disabled,passwordUpdatedAt,providerUserInfo(providerId,email))')
    if (token) url.searchParams.set('nextPageToken', token)
    const response = await fetch(url, {
      headers: { Authorization: 'Bearer ' + access_token },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) throw new Error('Firebase account enumeration unavailable')
    const body = await response.json()
    if (!body || (body.users !== undefined && !Array.isArray(body.users)) ||
      (body.nextPageToken !== undefined && typeof body.nextPageToken !== 'string')) {
      throw new Error('Invalid Firebase account enumeration response')
    }
    for (const user of body.users || []) {
      if (typeof user?.localId !== 'string' || !user.localId) continue
      const registration = registrationOf(user)
      authStatusCounts[registration.status] = (authStatusCounts[registration.status] || 0) + 1
      if (isRegistered(registration) || (registration.status === 'unsupported' && registration.email && registration.providers.length === 0)) {
        records.set(user.localId, { displayName: typeof user.displayName === 'string' ? user.displayName : '', registered: isRegistered(registration) })
      }
    }
    token = body.nextPageToken || undefined
    if (token && seenTokens.has(token)) throw new Error('Repeated Firebase pagination token')
    if (token) seenTokens.add(token)
  } while (token)
  return { records, authStatusCounts }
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
  const exactStatusCounts: Record<string, number> = {}
  if (authUsers) {
    // Batch enumeration can lag a newly linked account. Verify any existing
    // profile omitted by that listing using the exact UID lookup before exclusion.
    // Never admit a missing, disabled, anonymous or unsupported account.
    const omitted = candidates.filter(p => !authUsers.records.get(p.uid)?.registered)
    const unresolvedAuthOnly = [...authUsers.records].filter(([uid, account]) => !account.registered && !knownIds.has(uid) && !deletedSet.has(uid)).map(([uid]) => uid)
    const exact = await lookupRegistrations([...omitted.map(p => p.uid), ...unresolvedAuthOnly])
    for (const registration of exact.values()) exactStatusCounts[registration.status] = (exactStatusCounts[registration.status] || 0) + 1
    registered = candidates.filter(p => authUsers.records.get(p.uid)?.registered || isRegistered(exact.get(p.uid)))
    for (const [uid, account] of authUsers.records) {
      if (knownIds.has(uid) || deletedSet.has(uid) || !isArenaHuman(uid, {}) || (!account.registered && !isRegistered(exact.get(uid)))) continue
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
    for (const registration of registrations.values()) exactStatusCounts[registration.status] = (exactStatusCounts[registration.status] || 0) + 1
    registered = candidates.filter(p => isRegistered(registrations.get(p.uid)))
  }
  // Privacy-safe reconciliation counts: never log names, UIDs, emails or credentials.
  // Distinguish missing Firestore profiles from excluded Auth records in production.
  console.info('[RANKING_RECONCILIATION]', JSON.stringify({
    privateProfiles: users.length, publicProfiles: publicProfiles.length,
    uniqueProfileIds: knownIds.size, deletionMarkers: deletedIds.length,
    eligibleProfiles: candidates.length, filteredProfiles: knownIds.size - candidates.length,
    authEnumeration: authUsers?.authStatusCounts ?? null, exactLookup: exactStatusCounts,
    rankedProfiles: registered.length, partial: !authUsers,
  }))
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
