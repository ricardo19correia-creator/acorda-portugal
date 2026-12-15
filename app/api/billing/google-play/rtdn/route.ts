import { OAuth2Client } from 'google-auth-library'
import { extractUserCoins, getCanonicalBalancePayload } from '@/lib/economy-helpers'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { FieldValue } from 'firebase-admin/firestore'
import { logGooglePlayEvent, maskToken, verifyGooglePlayPurchaseToken } from '@/lib/google-play-server'
import { GOOGLE_PLAY_PACKAGE_NAME, isValidGooglePlayProduct } from '@/config/google-play-products'
import { createHash } from 'crypto'

export const dynamic = 'force-dynamic'

const ignored = () => NextResponse.json({ success: true, ignored: true })

/**
 * Treat RTDN as a hint only. The Google Play Developer API is authoritative:
 * no unauthenticated message may create a purchase or revoke a valid one.
 */
export async function POST(req: NextRequest) {
  try {
    // Pub/Sub authenticated push requires both the configured audience and sender.
    const audience = process.env.GOOGLE_PLAY_RTDN_AUDIENCE
    const serviceAccount = process.env.GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL
    if (!audience || !serviceAccount) return NextResponse.json({success:false,error:'RTDN_NOT_CONFIGURED'},{status:503})
    const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
    if (!token) return NextResponse.json({success:false,error:'UNAUTHORIZED'},{status:401})
    try {
      const ticket = await new OAuth2Client().verifyIdToken({idToken:token,audience})
      const identity = ticket.getPayload()
      if (!identity?.email_verified || identity.email !== serviceAccount) return NextResponse.json({success:false,error:'FORBIDDEN'},{status:403})
    } catch { return NextResponse.json({success:false,error:'UNAUTHORIZED'},{status:401}) }

    const body = await req.json().catch(() => ({}))
    const data = body?.message?.data
    if (typeof data !== 'string' || data.length > 20000) return ignored()

    let notification: any
    try {
      notification = JSON.parse(Buffer.from(data, 'base64').toString('utf8'))
    } catch {
      return ignored()
    }
    if (notification?.packageName !== GOOGLE_PLAY_PACKAGE_NAME) return ignored()
    if (notification.testNotification) return NextResponse.json({ success: true, test: true })

    const { notificationType, purchaseToken, sku } = notification.oneTimeProductNotification || {}
    if (
      notificationType !== 2 ||
      typeof purchaseToken !== 'string' ||
      !purchaseToken.trim() || purchaseToken.length > 4096 ||
      typeof sku !== 'string' || !isValidGooglePlayProduct(sku)
    ) return ignored()

    const purchaseKey = purchaseToken.trim()
    const hash = createHash('sha256').update(purchaseKey).digest('hex')
    const db = getAdminFirestore()
    const ref = db.collection('googlePlayPurchases').doc(`gp_${hash}`)
    const snapshot = await ref.get()
    const purchase = snapshot.data()
    if (!snapshot.exists || !purchase?.processed || purchase.revoked ||
        purchase.productId !== sku || purchase.packageName !== GOOGLE_PLAY_PACKAGE_NAME) return ignored()

    const result = await verifyGooglePlayPurchaseToken({
      packageName: GOOGLE_PLAY_PACKAGE_NAME, productId: sku, purchaseToken: purchaseKey,
    })
    if (result.purchaseState === 'UNSPECIFIED') {
      return NextResponse.json({ success: false, error: 'VERIFICATION_UNAVAILABLE' }, { status: 503 })
    }
    if (result.purchaseState !== 'CANCELED') return ignored()

    // A verified refund can reverse only the original grant, once. Never go below zero.
    // The unrecovered portion is recorded for manual review (no automatic ban or debt collection).
    await db.runTransaction(async (tx: import('firebase-admin/firestore').Transaction) => {
      const current = await tx.get(ref)
      const saved = current.data()
      if (!saved?.processed || saved.revoked || saved.productId !== sku || saved.packageName !== GOOGLE_PLAY_PACKAGE_NAME) return
      const uid = saved.userId
      const granted = Number(saved.acordasGranted)
      if (typeof uid !== 'string' || !uid || uid.includes('/') || !Number.isSafeInteger(granted) || granted < 0) throw new Error('INVALID_RECEIPT')
      const userRef = db.collection('users').doc(uid)
      const user = await tx.get(userRef)
      const balance = user.exists ? extractUserCoins(user.data()) : 0
      const reversed = Math.min(balance, granted)
      if (user.exists) {
        tx.update(userRef, getCanonicalBalancePayload(balance-reversed, () => FieldValue.serverTimestamp()))
        tx.set(userRef.collection('transactions').doc('gp_refund_'+hash), {
          type:'GOOGLE_PLAY_REFUND', provider:'Google Play', productId:sku,
          acordasGranted:-reversed, status:'Reembolsada', createdAt:FieldValue.serverTimestamp()
        })
      }
      tx.update(ref,{revoked:true,revokedAt:FieldValue.serverTimestamp(),rtdnNotificationType:notificationType,
        acordasReversed:reversed,unrecoveredAcordas:granted-reversed})
      if (granted > reversed) tx.set(db.collection('adminAlerts').doc('gp_refund_'+hash), {
        type:'GOOGLE_PLAY_REFUND_REVIEW', userId:uid, unrecoveredAcordas:granted-reversed, createdAt:FieldValue.serverTimestamp()
      })
    })
    logGooglePlayEvent('GOOGLE_PLAY_PURCHASE_FAILED', {
      productId: sku,
      maskedToken: maskToken(purchaseKey),
      error: 'RTDN_ONE_TIME_PRODUCT_CANCELED_VERIFIED',
    })
    return NextResponse.json({ success: true })
  } catch {
    console.error('[RTDN_EXCEPTION] Falha de verificação ou persistência.')
    // Pub/Sub must retry transient failures rather than silently acknowledge them.
    return NextResponse.json({ success: false, error: 'VERIFICATION_UNAVAILABLE' }, { status: 503 })
  }
}

export async function GET() {
  return NextResponse.json({
    status: 'online',
    service: 'Google Play RTDN Webhook Acorda Portugal',
  })
}
