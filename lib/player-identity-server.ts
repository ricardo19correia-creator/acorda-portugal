import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { getAvatarById, isValidAvatarId, isFreeAvatar } from '@/lib/avatars'
import { extractUserEquipped, extractUserInventory, extractUserLevel, extractUserXp, extractUserCoins, getCanonicalBalancePayload } from '@/lib/economy-helpers'
import { getNameChangeCost, normalizePlayerName, validatePlayerName } from '@/lib/player-name'
import { cookieSecret, ownsSession, SESSION_COLLECTION, type SessionRecord } from '@/lib/exclusive-session'

class IdentityError extends Error {
  constructor(message: string, public status = 400) { super(message) }
}
export async function updatePlayerIdentity(request: Request, identity: {uid: string; name?: string}, input: { displayName?: unknown; avatarId?: unknown; expectedNameChangeCost?: unknown }) {
  const uid = identity.uid
  if (input.displayName !== undefined && typeof input.displayName !== 'string') throw new IdentityError('Nome inválido.')
  if (input.avatarId !== undefined && typeof input.avatarId !== 'string') throw new IdentityError('Avatar inválido.')
  const name = typeof input.displayName === 'string' ? validatePlayerName(input.displayName) : undefined
  const avatar = typeof input.avatarId === 'string' ? input.avatarId : undefined
  const db: Firestore = getAdminFirestore()
  const userRef = db.collection('users').doc(uid)
  const publicRef = db.collection('publicProfiles').doc(uid)
  const presenceRef = db.collection('publicPresence').doc(uid)
  const sessionRef = db.collection(SESSION_COLLECTION).doc(uid)
  const deletedRef = db.collection('deleted_accounts').doc(uid)
  const secret = cookieSecret(request)
  return db.runTransaction(async tx => {
    const [privateSnap, publicSnap, presenceSnap, sessionSnap, deletedSnap] = await Promise.all([
      tx.get(userRef), tx.get(publicRef), tx.get(presenceRef), tx.get(sessionRef), tx.get(deletedRef),
    ])
    if (!privateSnap.exists || deletedSnap.exists || sessionSnap.data()?.adminBlocked || !ownsSession(sessionSnap.data() as SessionRecord | undefined, secret)) throw new IdentityError('Sessão inválida ou expirada.', 401)
    const data = privateSnap.data()!
    if (data.banned === true || data.suspended === true) throw new IdentityError('Sessão inválida ou expirada.', 401)
    const previous = extractUserEquipped(data)
    const owned = extractUserInventory(data).avatars
    // Do not change the currently equipped avatar during a nickname-only edit.
    let avatarId = previous.avatarId || getAvatarById().id
    let photoURL = previous.avatarImage || getAvatarById(avatarId).image
    if (avatar !== undefined) {
      if (!isValidAvatarId(avatar) || (!isFreeAvatar(avatar) && !owned.includes(avatar))) throw new IdentityError('Este avatar não pertence ao teu inventário.', 403)
      avatarId = avatar
      photoURL = getAvatarById(avatarId).image
    }
    const storedName = [data.displayName, data.name, identity.name].find(value => typeof value === 'string' && value.trim()) as string | undefined
    const displayName = name ?? storedName ?? 'Jogador'
    const publicName = displayName.split('@')[0].trim().slice(0, 24) || 'Jogador'
    const nameChanged = name !== undefined && name !== normalizePlayerName(storedName ?? 'Jogador')
    const count: unknown = data.nameChangeCount ?? 0
    const cost = nameChanged ? getNameChangeCost(count) : 0
    const balance = extractUserCoins(data)
    if (nameChanged) {
      if (!Number.isSafeInteger(cost)) throw new IdentityError('O limite de alterações de nome foi atingido.')
      if (input.expectedNameChangeCost !== cost) throw new IdentityError('O preço da alteração mudou. Confirma o valor atualizado e tenta novamente.', 409)
      if (!Number.isSafeInteger(balance) || balance < cost) throw new IdentityError('Não tens acordas suficientes para alterar o nome.', 409)
    }
    const nextCount = nameChanged ? Number(count) + 1 : (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 ? count : 0)
    const nameFields = nameChanged ? { name: displayName, displayName, username: displayName, nameChangeCount: nextCount, ...getCanonicalBalancePayload(balance - cost) } : {}
    const avatarFields = avatar !== undefined ? { avatar: photoURL, photoURL, avatarId, equippedAvatar: avatarId, equipped: { avatar: photoURL, avatarId } } : {}
    const stamp = FieldValue.serverTimestamp()
    if (nameChanged || avatar !== undefined) {
      tx.set(userRef, { ...nameFields, ...avatarFields, updatedAt: stamp }, { merge: true })
      const xp = extractUserXp(data)
      const publicIdentity = { uid, displayName: publicName, name: publicName, photoURL, avatar: photoURL, avatarId, equippedAvatar: avatarId, equipped: { avatar: photoURL, avatarId }, district: data.district || data.representedDistrict || 'Portugal', ...(data.city || data.representedCity ? { city: data.city || data.representedCity } : {}), xp, level: extractUserLevel(data, xp), rating: typeof data.rating === 'number' ? data.rating : 1000, wins1v1: typeof data.wins1v1 === 'number' ? data.wins1v1 : (data.stats?.duelsWon || 0) }
      tx.set(publicRef, publicSnap.exists ? { ...(nameChanged ? { displayName: publicName, name: publicName } : {}), ...avatarFields, updatedAt: stamp } : { ...publicIdentity, updatedAt: stamp }, { merge: true })
      if (presenceSnap.exists) tx.set(presenceRef, { ...(nameChanged ? { displayName: publicName } : {}), ...(avatar !== undefined ? { avatar: photoURL, photoURL } : {}), updatedAt: stamp }, { merge: true })
      if (nameChanged) tx.set(userRef.collection('nameChangeHistory').doc(String(nextCount)), { count: nextCount, cost, balanceAfter: balance - cost, createdAt: stamp })
    }
    return { displayName, photoURL, avatarId, nameChangeCount: nextCount, nameChangeCost: cost }
  })
}
export function playerIdentityError(error: unknown) {
  if (error instanceof IdentityError) return { status: error.status, message: error.message }
  if (error instanceof Error && error.message.startsWith('Escolhe um nome público')) return { status: 400, message: error.message }
  return { status: 500, message: 'Não foi possível guardar. Confirma a ligação e tenta novamente.' }
}
