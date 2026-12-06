import { verifyPlayerSession } from '@/lib/exclusive-session'
import { NextRequest, NextResponse } from 'next/server'
import { getStripeInstance, isStripeConfigured } from '@/lib/stripe'
import { getVipProductById } from '@/src/data/vipCatalog'
import { getAdminFirestore } from '@/lib/firebase-admin'

export const dynamic = 'force-dynamic'

async function resolveAuthenticatedUserId(req: NextRequest): Promise<string | null> {
  return (await verifyPlayerSession(req))?.uid || null
}

function privateJson(body: unknown, init?: ResponseInit) {
  return NextResponse.json(body, {
    ...init,
    headers: { 'Cache-Control': 'private, no-store, max-age=0', Vary: 'Authorization' },
  })
}

export async function GET(req: NextRequest) {
  try {
    const authUserId = await resolveAuthenticatedUserId(req)
    if (!authUserId) {
      return privateJson(
        { ok: false, success: false, error: { code: 'UNAUTHENTICATED', message: 'Inicia sessão para consultar a compra.' } },
        { status: 401 }
      )
    }

    const { searchParams } = new URL(req.url)
    const sessionId = searchParams.get('session_id') || searchParams.get('sessionId')

    if (!sessionId || typeof sessionId !== 'string') {
      return privateJson(
        { ok: false, success: false, error: { code: 'MISSING_SESSION_ID', message: 'Identificador de sessão Stripe ausente.' } },
        { status: 400 }
      )
    }

    if (!isStripeConfigured()) {
      return privateJson(
        { ok: false, success: false, error: { code: 'PAYMENT_PROVIDER_NOT_CONFIGURED', message: 'Gateway Stripe não configurado.' } },
        { status: 503 }
      )
    }

    const stripe = getStripeInstance()
    const session = await stripe.checkout.sessions.retrieve(sessionId).catch(() => null)

    if (!session) {
      return privateJson(
        { ok: false, success: false, error: { code: 'SESSION_NOT_FOUND', message: 'Sessão Stripe não encontrada.' } },
        { status: 404 }
      )
    }

    const isPaid = session.payment_status === 'paid'
    const sessionUserId = session.client_reference_id || session.metadata?.userId
    const productId = session.metadata?.productId
    const vipProduct = productId ? getVipProductById(productId) : null

    // Verificar se o utilizador autenticado é o dono da sessão (Segurança UID)
    if (!sessionUserId || authUserId !== sessionUserId) {
      return privateJson(
        { ok: false, success: false, error: { code: 'FORBIDDEN', message: 'Não tens permissão para aceder a esta sessão.' } },
        { status: 403 }
      )
    }

    // Verificar se o Firestore já registou a entrega via webhook
    let isProcessed = false
    let isOwned = false
    let serialNumber: string | null = null

    try {
      const db = getAdminFirestore()
      const purchaseDoc = await db.collection('vip_purchases').doc(sessionId).get()
      if (purchaseDoc.exists) {
        isProcessed = true
        serialNumber = purchaseDoc.data()?.serialNumber || null
      }

      if (sessionUserId && productId) {
        const entitlementDoc = await db
          .collection('users')
          .doc(sessionUserId)
          .collection('entitlements')
          .doc(productId)
          .get()

        if (entitlementDoc.exists && entitlementDoc.data()?.status === 'active') {
          isOwned = true
          if (!serialNumber) serialNumber = entitlementDoc.data()?.serialNumber || null
        }
      }
    } catch {
      // Se Firestore não estiver acessível, reflete apenas o estado de pagamento do Stripe
    }

    return privateJson({
      ok: true,
      success: true,
      paid: isPaid,
      processed: isProcessed,
      owned: isOwned,
      paymentStatus: session.payment_status,
      productId: productId || null,
      productName: vipProduct?.name || null,
      priceEur: vipProduct?.priceEUR || null,
      serialNumber,
      message: isPaid
        ? isProcessed || isOwned
          ? 'Pagamento confirmado e item entregue no inventário!'
          : 'Pagamento recebido. A processar entrega atómica via webhook...'
        : 'O pagamento ainda não foi confirmado.',
    })
  } catch (err: any) {
    console.error('[CHECKOUT_STATUS_ERROR]:', err)
    return privateJson(
      { ok: false, success: false, error: { code: 'INTERNAL_ERROR', message: 'Erro ao consultar estado.' } },
      { status: 500 }
    )
  }
}
 
