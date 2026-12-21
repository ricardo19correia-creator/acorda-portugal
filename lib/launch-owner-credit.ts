import { getAdminFirestore } from '@/lib/firebase-admin'
import { getCanonicalBalancePayload, extractUserCoins } from '@/lib/economy-helpers'
import { FieldValue } from 'firebase-admin/firestore'
import type { VerifiedPlayerIdentity } from '@/lib/personal-avatar-auth'

const RESET_ID = 'launch-reset-2026-12-08-r1'
const OWNER_EMAIL = 'ricardo19correia@gmail.com'
export const LAUNCH_OWNER_CREDIT = 4_000_000

/** A single, server-authoritative virtual credit to the verified new founder account. */
export async function grantLaunchOwnerCredit(identity: VerifiedPlayerIdentity): Promise<boolean> {
  if (identity.anonymous || identity.emailVerified !== true || identity.email?.trim().toLowerCase() !== OWNER_EMAIL) return false
  const db = getAdminFirestore()
  const marker = db.collection('launchOperations').doc(RESET_ID)
  const user = db.collection('users').doc(identity.uid)
  const tombstone = db.collection('deleted_accounts').doc(identity.uid)
  const receipt = user.collection('transactions').doc(RESET_ID)
  return db.runTransaction(async (tx:any) => {
    // Check the permanent marker first. A completed one-time credit does not
    // need three more reads on every session check. Never trust a local cache.
    const reset = await tx.get(marker)
    const operation = reset.data()
    if (!reset.exists || operation?.status !== 'complete' || operation?.ownerEmail !== OWNER_EMAIL || operation?.creditAmount !== LAUNCH_OWNER_CREDIT || operation?.creditClaimedBy) return false
    const [profile, deleted, previous] = await Promise.all([tx.get(user),tx.get(tombstone),tx.get(receipt)])
    if (!profile.exists || deleted.exists || previous.exists) return false
    const balance = extractUserCoins(profile.data()) + LAUNCH_OWNER_CREDIT
    tx.update(user, getCanonicalBalancePayload(balance, () => FieldValue.serverTimestamp()))
    tx.create(receipt,{id:RESET_ID,userId:identity.uid,type:'ADMIN_CREDIT',amount:LAUNCH_OWNER_CREDIT,reason:'Crédito único de lançamento do proprietário',createdAt:FieldValue.serverTimestamp()})
    tx.update(marker,{creditClaimedBy:identity.uid,creditClaimedAt:FieldValue.serverTimestamp()})
    return true
  })
}
