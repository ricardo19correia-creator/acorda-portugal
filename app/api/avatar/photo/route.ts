import { randomBytes } from 'node:crypto'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import { getAdminApp, getAdminFirestore } from '@/lib/firebase-admin'
import { PERSONAL_AVATAR_MAX_BYTES, personalAvatarUrl } from '@/lib/personal-avatar'
import { sanitizePersonalAvatar } from '@/lib/personal-avatar-image'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function failure(message: string, status: number) {
  return Response.json({ ok: false, error: message }, { status })
}

async function readBoundedBody(req: Request): Promise<Buffer> {
  const announced = Number(req.headers.get('content-length') || 0)
  if (announced > PERSONAL_AVATAR_MAX_BYTES || !req.body) throw new Error('SIZE')
  const reader = req.body.getReader()
  const pieces: Uint8Array[] = []
  let length = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > PERSONAL_AVATAR_MAX_BYTES) {
        await reader.cancel()
        throw new Error('SIZE')
      }
      pieces.push(value)
    }
  } finally { reader.releaseLock() }
  return Buffer.concat(pieces, length)
}

export async function POST(req: Request) {
  // Strict Firebase Admin verification. No mock tokens, unsigned JWTs, request UIDs or fallbacks.
  const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) return failure('Inicia sessão para alterar o teu avatar.', 401)

  let uid: string
  try {
    const decoded = await getAuth(getAdminApp()).verifyIdToken(token, true)
    if (decoded.firebase.sign_in_provider === 'anonymous') return failure('Cria uma conta para alterar o avatar.', 403)
    uid = decoded.uid
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) return failure('Conta inválida.', 403)
  } catch {
    return failure('Sessão inválida ou expirada.', 401)
  }

  if (req.headers.get('content-type')?.split(';')[0].trim() !== 'image/jpeg') {
    return failure('Seleciona uma imagem válida.', 415)
  }

  let image: Buffer
  try {
    const input = await readBoundedBody(req)
    image = await sanitizePersonalAvatar(input)
    if (image.length > PERSONAL_AVATAR_MAX_BYTES) throw new Error('SIZE')
  } catch (error) {
    return failure(error instanceof Error && error.message === 'SIZE' ? 'A imagem é demasiado grande.' : 'Não foi possível ler esta imagem.', 400)
  }

  const version = randomBytes(12).toString('hex')
  const photoURL = personalAvatarUrl(uid, version)

  try {
    const db: Firestore = getAdminFirestore()
    const userRef = db.collection('users').doc(uid)
    const photoRef = userRef.collection('avatarPhotos').doc('current')
    const publicRef = db.collection('publicProfiles').doc(uid)
    const presenceRef = db.collection('publicPresence').doc(uid)
    const deletedRef = db.collection('deleted_accounts').doc(uid)
    await db.runTransaction(async (tx) => {
      const [user, photo, publicProfile, presence, deleted] = await Promise.all([
        tx.get(userRef), tx.get(photoRef), tx.get(publicRef), tx.get(presenceRef), tx.get(deletedRef),
      ])
      if (!user.exists || deleted.exists) throw new Error('PROFILE_NOT_FOUND')
      const previous = photo.data()?.updatedAt?.toMillis?.() || 0
      if (Date.now() - previous < 15_000) throw new Error('RATE_LIMIT')
      const now = FieldValue.serverTimestamp()
      const fields = { avatar: photoURL, photoURL, equipped: { avatar: photoURL }, updatedAt: now }
      tx.set(photoRef, { image, version, updatedAt: now })
      tx.set(userRef, fields, { merge: true })
      // Do not create a partial ranking record for a user without a public profile.
      if (publicProfile.exists) tx.set(publicRef, fields, { merge: true })
      if (presence.exists) tx.set(presenceRef, { avatar: photoURL, photoURL, updatedAt: now }, { merge: true })
    })
    // Firestore is authoritative; synchronize the Auth fallback where possible.
    await getAuth(getAdminApp()).updateUser(uid, { photoURL }).catch(() => undefined)
    return Response.json({ ok: true, photoURL }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    const reason = error instanceof Error ? error.message : ''
    if (reason === 'PROFILE_NOT_FOUND') return failure('Perfil não encontrado.', 404)
    if (reason === 'RATE_LIMIT') return failure('Aguarda alguns segundos antes de alterar novamente.', 429)
    console.error('[PERSONAL_AVATAR] Falha ao guardar imagem.')
    return failure('Não foi possível guardar a imagem. Tenta novamente.', 500)
  }
}
