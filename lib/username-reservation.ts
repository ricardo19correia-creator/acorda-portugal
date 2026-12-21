import { createHash } from 'node:crypto'
import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import { extractUserCoins, getCanonicalBalancePayload } from '@/lib/economy-helpers'
import { parseUsername, planUsernameWrite, usernameKey, UsernamePolicyError } from '@/lib/username-policy'

export const USERNAME_COLLECTION = 'playerUsernames'
export const USERNAME_STATE = 'runtimeConfig/usernames'
export const usernameRef = (db: Firestore, key: string) => db.collection(USERNAME_COLLECTION)
  .doc(createHash('sha256').update(key, 'utf8').digest('hex'))

export async function saveReservedUsername(db: Firestore, uid: string, input: {
  proposed: unknown
  expectedCurrentName?: unknown
  confirmCost?: unknown
  initial?: boolean
}) {
  const { key } = parseUsername(input.proposed)
  const userRef = db.collection('users').doc(uid)
  const publicRef = db.collection('publicProfiles').doc(uid)
  const presenceRef = db.collection('publicPresence').doc(uid)
  const nameRef = usernameRef(db, key)
  return db.runTransaction(async tx => {
    const [state, user, deleted, publicProfile, presence, reserved] = await tx.getAll(db.doc(USERNAME_STATE), userRef, db.collection('deleted_accounts').doc(uid), publicRef, presenceRef, nameRef)
    if (state.get('enforce') !== true) throw new UsernamePolicyError('inactive','O registo de nomes ainda não está ativo.')
    if (state.get('ready') !== true) throw new UsernamePolicyError('unavailable','O registo de nomes ainda não está disponível. Tenta novamente mais tarde.')
    const data = user.data()
    if (!data || deleted.exists || data.banned === true || data.suspended === true) throw new UsernamePolicyError('profile','Perfil indisponível.')
    // Only the server marks a newly provisioned profile as waiting for its initial name.
    const hasPriorName = data.usernameChosen === true || data.usernamePending !== true
    const currentName = [data.name, data.displayName, data.username].find(value => typeof value === 'string' && value.trim())
    const sameName = hasPriorName && usernameKey(currentName) === key
    if (hasPriorName && !sameName && (input.initial || usernameKey(currentName) !== usernameKey(input.expectedCurrentName))) {
      throw new UsernamePolicyError('confirm', 'Confirma o nome atual no perfil antes de tentares outra vez.')
    }
    const ledger = extractUserCoins(data)
    const occupants = reserved.get('uids')
    const otherOwner = Array.isArray(occupants) ? occupants.find(candidate => typeof candidate === 'string' && candidate !== uid) : undefined
    const write = planUsernameWrite({uid, proposed: input.proposed, hasPriorName, currentName, reservedBy: otherOwner,
      balance: ledger, confirmCost: typeof input.confirmCost === 'number' ? input.confirmCost : undefined})
    if (write.unchanged) return write

    // Read the previous reservation before any writes. Older duplicate names
    // can remain associated with multiple existing accounts without auto-renaming.
    const oldRef = typeof data.usernameKey === 'string' && data.usernameKey !== key ? usernameRef(db, data.usernameKey) : undefined
    const old = oldRef ? await tx.get(oldRef) : undefined
    const now = FieldValue.serverTimestamp()
    const profilePatch = { name: write.name, displayName: write.name, username: write.name }
    tx.set(nameRef, { key, uids: [uid], updatedAt: now }, { merge: true })
    if (oldRef && old?.exists) {
      const previousOwners = old.get('uids')
      if (Array.isArray(previousOwners) && previousOwners.includes(uid)) {
        const remaining = previousOwners.filter(owner => owner !== uid)
        if (remaining.length) tx.update(oldRef, { uids: remaining, updatedAt: now })
        else tx.delete(oldRef)
      }
    }
    tx.set(userRef, { ...profilePatch, username: write.name, usernameKey: key, usernameChosen: true, usernamePending: false,
      ...(write.charge ? getCanonicalBalancePayload(write.balance) : {}), updatedAt: now }, { merge: true })
    if (publicProfile.exists) tx.set(publicRef, { ...profilePatch, updatedAt: now }, { merge: true })
    if (presence.exists) tx.set(presenceRef, { displayName: write.name, updatedAt: now }, { merge: true })
    if (write.charge) {
      tx.create(userRef.collection('usernameChanges').doc(), {
        type: 'debit', reason: 'username_rename', amount: write.charge,
        balanceBefore: ledger, balanceAfter: write.balance, createdAt: now,
      })
    }
    return write
  })
}
