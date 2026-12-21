import { doc, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db, auth } from '@/lib/firebase'
import { getAvatarById, isValidAvatarId, isFreeAvatar } from '@/lib/avatars'
import { extractUserEquipped, extractUserInventory, extractUserLevel, extractUserXp } from '@/lib/economy-helpers'

export function validatePlayerName(value: string): string {
  const name = value.trim().replace(/\s+/gu, ' ')
  if (!name || name.length > 24 || /[@\u0000-\u001F\u007F]/u.test(name)) {
    throw new Error('Escolhe um nome público entre 1 e 24 caracteres, sem email ou caracteres de controlo.')
  }
  return name
}

/**
 * Change only public identity fields. Read ownership and the current picture
 * inside the same transaction so a nickname edit never reverts an avatar equipped
 * on another screen/device. Nested merge preserves all other equipped items.
 */
export async function savePlayerIdentity(input: { uid: string; displayName?: string; avatarId?: string }) {
  if (!auth.currentUser || auth.currentUser.uid !== input.uid) throw new Error('Sessão expirada. Volta a iniciar sessão.')
  const name = input.displayName === undefined ? undefined : validatePlayerName(input.displayName)
  const userRef = doc(db, 'users', input.uid)
  const publicRef = doc(db, 'publicProfiles', input.uid)
  const presenceRef = doc(db, 'publicPresence', input.uid)

  return runTransaction(db, async tx => {
    const [privateSnap, publicSnap, presenceSnap] = await Promise.all([
      tx.get(userRef), tx.get(publicRef), tx.get(presenceRef),
    ])
    if (!privateSnap.exists()) throw new Error('Perfil indisponível. Atualiza os teus dados e tenta novamente.')
    if (auth.currentUser?.uid !== input.uid) throw new Error('A sessão mudou. Tenta novamente.')
    const data = privateSnap.data()
    const previous = extractUserEquipped(data)
    const owned = extractUserInventory(data).avatars
    let avatarId = owned.includes(previous.avatarId) ? previous.avatarId : getAvatarById().id
    let photoURL = getAvatarById(avatarId).image
    if (input.avatarId !== undefined) {
      if (!isValidAvatarId(input.avatarId) || (!isFreeAvatar(input.avatarId) && !owned.includes(input.avatarId))) {
        throw new Error('Este avatar não pertence ao teu inventário.')
      }
      avatarId = input.avatarId
      photoURL = getAvatarById(avatarId).image
    }
    const storedName = [data.displayName, data.name, auth.currentUser.displayName].find(value => typeof value === 'string' && value.trim())
    const displayName: string = name ?? storedName ?? 'Jogador'
    // Legacy profiles may still hold an email in the name field. Never copy it
    // into the public ranking/presence while equipping an avatar.
    const publicName = displayName.split('@')[0].trim().slice(0, 24) || 'Jogador'
    const nameFields = name === undefined ? {} : { name, displayName: name }
    const avatarFields = {
      avatar: photoURL, photoURL, avatarId, equippedAvatar: avatarId,
      equipped: { avatar: photoURL, avatarId },
    }
    const timestamp = serverTimestamp()
    tx.set(userRef, { ...nameFields, ...avatarFields, updatedAt: timestamp }, { merge: true })
    const xp = extractUserXp(data)
    const publicIdentity = {
      uid: input.uid, displayName: publicName, name: publicName, photoURL, avatar: photoURL,
      avatarId, equippedAvatar: avatarId, equipped: { avatar: photoURL, avatarId },
      district: data.district || data.representedDistrict || 'Portugal',
      ...(data.city || data.representedCity ? { city: data.city || data.representedCity } : {}),
      xp, level: extractUserLevel(data, xp), rating: typeof data.rating === 'number' ? data.rating : 1000,
      wins1v1: typeof data.wins1v1 === 'number' ? data.wins1v1 : (data.stats?.duelsWon || 0),
    }
    tx.set(publicRef, publicSnap.exists() ? {
      ...(name === undefined ? {} : {displayName:publicName,name:publicName}), photoURL, avatar: photoURL, avatarId, equippedAvatar: avatarId, equipped: { avatar: photoURL, avatarId }, updatedAt: timestamp,
    } : { ...publicIdentity, updatedAt: timestamp }, { merge: true })
    if (presenceSnap.exists()) {
      tx.set(presenceRef, {
        ...(name===undefined?{}:{displayName:publicName}), avatar: photoURL, photoURL, updatedAt: timestamp,
      }, { merge: true })
    }
    return { displayName, photoURL, avatarId }
  })
}
