import { NextResponse } from 'next/server'
import { getPaymentConfigStatus } from '@/lib/vip-service'
import { getAllVipProducts } from '@/src/data/vipCatalog'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { getAdminFirestore } from '@/lib/firebase-admin'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Authorization, Cookie' }

export async function GET(request: Request) {
  try {
    const userId = new URL(request.url).searchParams.get('user_id')
    const products = getAllVipProducts()
    const userEntitlements: Record<string, unknown> = {}
    if (userId && !userId.startsWith('guest_')) {
      const current = await verifyPlayerSession(request)
      if (!current || current.uid !== userId) return NextResponse.json({ success: false, message: 'Sessão inválida.' }, { status: 401, headers })
      const snapshot = await getAdminFirestore().collection('users').doc(current.uid).collection('entitlements').get()
      for (const doc of snapshot.docs) {
        const entitlement = doc.data()
        if (entitlement.status === 'active') {
          // No payment references or other private billing data in catalog status.
          userEntitlements[doc.id] = { productId: doc.id, status: 'active', entitlementType: entitlement.entitlementType || 'permanent' }
        }
      }
    }
    return NextResponse.json({
      success: true,
      providerConfig: getPaymentConfigStatus(),
      totalVipProducts: products.length,
      products,
      userEntitlements,
    }, { headers })
  } catch {
    return NextResponse.json({ success: false, message: 'Erro ao carregar estado VIP.' }, { status: 503, headers })
  }
}
