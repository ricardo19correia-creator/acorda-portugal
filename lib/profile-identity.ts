import { doc, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db, auth } from '@/lib/firebase'
import { getAvatarById, isValidAvatarId } from '@/lib/avatars'
import { extractUserEquipped, extractUserInventory, extractUserLevel, extractUserXp } from '@/lib/economy-helpers'
import { STARTER_AVATAR_ID } from '@/data/constants'

export function validatePlayerName(value: string): string {
  const name = value.trim().replace(/\s+/gu, ' ')
  if (!name || name.length > 24 || /[@\u0000-\u001F\u007F]/u.test(name)) {
    throw new Error('Escolhe um nome público entre 1 e 24 caracteres, sem email ou caracteres de controlo.')
  }
  return name
}

/**
 * Change only public identity fields. Read ownership and the current picture
 * inside the same transaction so a nickname edit never reverts a photo uploaded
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
    let avatarId = previous.avatarId
    let photoURL = previous.avatarImage
    if (input.avatarId !== undefined) {
      const owned = extractUserInventory(data).avatars
      if (!isValidAvatarId(input.avatarId) || (input.avatarId !== STARTER_AVATAR_ID && !owned.includes(input.avatarId))) {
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
    const avatarFields = input.avatarId === undefined ? {} : {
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
      displayName: publicName, name: publicName, photoURL, avatar: photoURL, avatarId, equippedAvatar: avatarId, equipped: { avatar: photoURL, avatarId }, updatedAt: timestamp,
    } : { ...publicIdentity, updatedAt: timestamp }, { merge: true })
    if (presenceSnap.exists()) {
      tx.set(presenceRef, {
        displayName: publicName, avatar: photoURL, photoURL, updatedAt: timestamp,
      }, { merge: true })
    }
    return { displayName, photoURL, avatarId }
  })
}
