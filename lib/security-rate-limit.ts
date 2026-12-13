import { createHash, createHmac } from 'node:crypto'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { NextResponse } from 'next/server'

/** One transactional counter per scope and identity, shared across all instances.
 * No raw address is stored. Configure Firestore TTL on expiresAt and
 * SECURITY_RATE_LIMIT_SECRET for keyed guest address pseudonyms.
 * A storage failure rejects the protected mutation instead of silently bypassing it.
 */
export async function securityRateLimit(scope: string, subject: string, limit: number, windowSeconds: number) {
  const now = Date.now()
  const windowMs = windowSeconds * 1000
  const bucket = Math.floor(now / windowMs)
  const secret = process.env.SECURITY_RATE_LIMIT_SECRET
  const key = secret
    ? createHmac('sha256', secret).update(scope + ':' + subject).digest('hex')
    : createHash('sha256').update(scope + ':' + subject).digest('hex')
  const db = getAdminFirestore()
  const ref = db.collection('securityRateLimits').doc(key)
  const allowed = await db.runTransaction(async (tx: import('firebase-admin/firestore').Transaction) => {
    const snap = await tx.get(ref)
    const previous = snap.data()
    const count = previous?.bucket === bucket && Number.isSafeInteger(previous?.count) ? previous.count : 0
    if (count >= limit) return false
    tx.set(ref, {scope, bucket, count: count + 1, expiresAt: new Date(now + Math.max(86400000, windowMs * 2))})
    return true
  })
  if (allowed) return null
  return NextResponse.json({success:false, error:'Demasiados pedidos. Tenta novamente mais tarde.'}, {
    status:429, headers:{'Retry-After':String(Math.max(1,Math.ceil(((bucket+1)*windowMs-now)/1000)))}
  })
}

/** Vercel supplies the original address; never accept an arbitrary client field. */
export function guestRateSubject(req: Request) {
  const address = req.headers.get('x-vercel-forwarded-for') || (process.env.VERCEL ? req.headers.get('x-forwarded-for') : '')
  return 'guest:' + (address?.split(',')[0]?.trim().slice(0,64) || 'unknown')
}
