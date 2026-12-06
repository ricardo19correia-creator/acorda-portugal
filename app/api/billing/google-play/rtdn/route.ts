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

    const token = purchaseToken.trim()
    const hash = createHash('sha256').update(token).digest('hex')
    const ref = getAdminFirestore().collection('googlePlayPurchases').doc(`gp_${hash}`)
    const snapshot = await ref.get()
    const purchase = snapshot.data()
    if (!snapshot.exists || !purchase?.processed || purchase.revoked ||
        purchase.productId !== sku || purchase.packageName !== GOOGLE_PLAY_PACKAGE_NAME) return ignored()

    const result = await verifyGooglePlayPurchaseToken({
      packageName: GOOGLE_PLAY_PACKAGE_NAME, productId: sku, purchaseToken: token,
    })
    if (result.purchaseState === 'UNSPECIFIED') {
      return NextResponse.json({ success: false, error: 'VERIFICATION_UNAVAILABLE' }, { status: 503 })
    }
    if (result.purchaseState !== 'CANCELED') return ignored()

    await ref.update({
      revoked: true,
      revokedAt: FieldValue.serverTimestamp(),
      rtdnNotificationType: notificationType,
    })
    logGooglePlayEvent('GOOGLE_PLAY_PURCHASE_FAILED', {
      productId: sku,
      maskedToken: maskToken(token),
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
