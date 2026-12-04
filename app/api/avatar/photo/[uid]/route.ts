import { getAdminFirestore } from '@/lib/firebase-admin'
import { isPersonalAvatarUrl, personalAvatarUrl } from '@/lib/personal-avatar'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function notFound() {
  return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
}

export async function GET(req: Request, { params }: { params: Promise<{ uid: string }> }) {
  const { uid } = await params
  const version = new URL(req.url).searchParams.get('v') || ''
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid) || !/^[a-f0-9]{24}$/.test(version)) return notFound()
  try {
    const db = getAdminFirestore()
    const userRef = db.collection('users').doc(uid)
    const [user, photo] = await Promise.all([userRef.get(), userRef.collection('avatarPhotos').doc('current').get()])
    const data = photo.data()
    // Only serve the current, publicly selected photo. A removed/replaced avatar is not retained here.
    if (!user.exists || !data?.image || data.version !== version || !isPersonalAvatarUrl(user.data()?.photoURL, uid) ||
        user.data()?.photoURL !== personalAvatarUrl(uid, data.version)) return notFound()
    return new Response(new Uint8Array(data.image), {
      headers: {
        'Content-Type': 'image/jpeg',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=60, s-maxage=60',
      },
    })
  } catch {
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
