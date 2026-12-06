import { verifyPlayerSession } from '@/lib/exclusive-session'
import { NextRequest, NextResponse } from 'next/server'
import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import { getAdminAuth, getAdminFirestore } from '@/lib/firebase-admin'
import { achievementStatuses, summarizeRealDuels } from '@/lib/achievement-progress'
import { extractUserCoins, extractUserXp, extractUserInventory, getCanonicalBalancePayload } from '@/lib/economy-helpers'
import { ACHIEVEMENTS_LIST } from '@/data/achievements'
import { readArenaRanking } from '@/lib/arena-ranking-source'
import { rankPlayers } from '@/app/rankings/arena-data'
import { resolveTitle } from '@/lib/titles'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

async function processAchievements(request: NextRequest, claimId?: string) {
  try {
    const bearer = request.headers.get('authorization')
    if (!bearer?.startsWith('Bearer ')) return json({ error: 'Inicia sessão para consultar as tuas conquistas.' }, 401)
    const token = await verifyPlayerSession(request, bearer.slice(7)).catch(() => null)
    if (!token?.uid || token.firebase?.sign_in_provider === 'anonymous') return json({ error: 'Sessão inválida. Inicia sessão novamente.' }, 401)
    const uid = token.uid
    const db: Firestore = getAdminFirestore()
    const userRef = db.collection('users').doc(uid)
    // Root collection is server-only under existing default-deny Firestore rules.
    const stateRef = db.collection('achievementProgress').doc(uid)
    const duels = db.collection('duels')
    const result = await db.runTransaction(async (tx: FirebaseFirestore.Transaction) => {
      const [user, state, a, b] = await Promise.all([
        tx.get(userRef), tx.get(stateRef),
        tx.get(duels.where('playerA.uid', '==', uid)), tx.get(duels.where('playerB.uid', '==', uid)),
      ])
      if (!user.exists) return { error: 'Perfil ainda não disponível.', status: 404 }
      const data = user.data() || {}
      const persisted = state.data() || {}
      const history = summarizeRealDuels(uid, [...a.docs, ...b.docs].map(d => ({ id: d.id, data: d.data() })))
      let coins = extractUserCoins(data, 0)
      const xp = extractUserXp(data, 0)
      const completed = { ...(persisted.completed || {}) }
      const claims = { ...(persisted.claims || {}) }
      // Only query the ranking while an unearned placement still needs confirmation.
      // Never permanently grant a national rank from a partial snapshot.
      const needsRank = xp > 0 && (completed.ach_top10_nacional !== true || completed.ach_rei_portugal !== true)
      const board = needsRank ? await readArenaRanking(db, query => tx.get(query)) : null
      const position = board && !board.partial ? rankPlayers(board.players, 'nacional').find(player => player.uid === uid)?.pos : undefined
      const verified = { ...history, nationalRank: position ?? null, rankingIncomplete: board?.partial === true }
      let statuses = achievementStatuses(data, verified, coins, xp, completed, claims)
      let changed = false
      for (const ach of statuses) {
        if (ach.isCompleted && completed[ach.id] !== true) { completed[ach.id] = true; changed = true }
        if (ach.isClaimed && claims[ach.id] !== true) { claims[ach.id] = true; changed = true }
      }
      let alreadyClaimed = false
      if (claimId) {
        const ach = statuses.find(item => item.id === claimId)
        if (!ach) return { error: 'Conquista inexistente.', status: 404 }
        if (ach.isClaimed) {
          alreadyClaimed = true
        } else if (!ach.canClaim) {
          return { error: 'Ainda não atingiste os requisitos desta conquista.', status: 409 }
        } else {
          const inventory = extractUserInventory(data)
          const updates: Record<string, any> = {
            ...getCanonicalBalancePayload(coins + ach.reward.coins, () => FieldValue.serverTimestamp()),
            ['claimedAchievements.' + ach.id]: true,
            unlockedAchievements: FieldValue.arrayUnion(ach.id),
          }
          // Mirror each utility balance from the canonical existing stock, never blindly
          // increment a stale alias or grant the reward a second time.
          if (ach.reward.utilities?.fiftyFifty) {
            const next = inventory.utilities.fiftyFifty + ach.reward.utilities.fiftyFifty
            for (const key of ['inventory.utilities.fiftyFifty','consumables.help5050','powerUps.fiftyFifty','inventory.AID_002','inventory.aid_50_50','inventory.consumable_50_50','inventory.help5050','inventory.ajuda_5050']) updates[key] = next
          }
          if (ach.reward.utilities?.freezeTime) {
            const next = inventory.utilities.freezeTime + ach.reward.utilities.freezeTime
            for (const key of ['inventory.utilities.freezeTime','consumables.freezeTime','powerUps.freezeTime','inventory.AID_004','inventory.aid_freeze_time','inventory.consumable_congelar_tempo','inventory.freezeTime','inventory.ajuda_congelar']) updates[key] = next
          }
          if (ach.reward.title) {
            const titleId = resolveTitle(ach.reward.title)?.id || ach.reward.title
            updates['inventory.titles'] = FieldValue.arrayUnion(titleId)
            updates.ownedTitleIds = FieldValue.arrayUnion(titleId)
          }
          tx.update(userRef, updates)
          tx.set(userRef.collection('transactions').doc('achievement_' + ach.id), {
            id: 'achievement_' + ach.id, userId: uid, type: 'earn', amount: ach.reward.coins,
            reason: 'Conquista: ' + ach.title, achievementId: ach.id, createdAt: FieldValue.serverTimestamp(),
          })
          coins += ach.reward.coins
          claims[ach.id] = true
          changed = true
          statuses = achievementStatuses(data, verified, coins, xp, completed, claims)
          for (const item of statuses) if (item.isCompleted && completed[item.id] !== true) { completed[item.id] = true; changed = true }
        }
      }
      if (changed) tx.set(stateRef, { uid, completed, claims, updatedAt: FieldValue.serverTimestamp() }, { merge: true })
      return { achievements: statuses, coins, alreadyClaimed, verifiedDuels: history.duelsWon, status: 200 }
    })
    if ('error' in result) return json({ error: result.error }, result.status)
    return json({ success: true, achievements: result.achievements, coins: result.coins, alreadyClaimed: result.alreadyClaimed })
  } catch (e) {
    console.error('[ACHIEVEMENTS]', e)
    return json({ error: 'Não foi possível confirmar as conquistas. Tenta novamente.' }, 503)
  }
}

export async function GET(request: NextRequest) { return processAchievements(request) }
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  if (typeof body?.achievementId !== 'string' || !ACHIEVEMENTS_LIST.some(a => a.id === body.achievementId)) return json({ error: 'Conquista inválida.' }, 400)
  return processAchievements(request, body.achievementId)
}
