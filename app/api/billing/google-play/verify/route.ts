import { verifyPlayerSession } from '@/lib/exclusive-session'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { FieldValue } from 'firebase-admin/firestore'
import { createHash } from 'crypto'
import {
  getGooglePlayProductById,
  GOOGLE_PLAY_PACKAGE_NAME,
} from '@/config/google-play-products'
import {
  verifyGooglePlayPurchaseToken,
  consumeGooglePlayPurchase,
  acknowledgeGooglePlayPurchase,
  logGooglePlayEvent,
  maskToken,
} from '@/lib/google-play-server'
import { extractUserCoins, getCanonicalBalancePayload } from '@/lib/economy-helpers'

export const dynamic = 'force-dynamic'

/**
 * Gera um ID de documento estável e seguro no Firestore a partir do purchaseToken
 */
function getPurchaseDocId(purchaseToken: string): string {
  // Hash SHA-256 para evitar caracteres ilegais em IDs de documentos do Firestore
  const hash = createHash('sha256').update(purchaseToken.trim()).digest('hex')
  return `gp_${hash}`
}

/**
 * Autentica o utilizador através do Firebase Bearer ID Token
 */
async function resolveAuthenticatedUserId(req: NextRequest): Promise<string | null> {
  return (await verifyPlayerSession(req))?.uid || null
}

function reject(code: string, message: string, status = 400) {
  return NextResponse.json({ success: false, error: { code, message } }, { status })
}

function receiptBelongsToAccount(googleAccountId: string | undefined, uid: string): boolean {
  const digest = createHash('sha256').update(uid).digest('hex')
  // Compatibility with older Android builds that sent the exact opaque Firebase UID.
  return Boolean(googleAccountId && (googleAccountId === digest || (uid.length <= 64 && googleAccountId === uid)))
}

async function finalizeDelivery(params: { packageName: string; productId: string; purchaseToken: string }, purchaseRef: any, permanent: boolean) {
  const result = permanent ? await acknowledgeGooglePlayPurchase(params) : await consumeGooglePlayPurchase(params)
  if (result.success) {
    await purchaseRef.set({ consumptionConfirmed: true, consumedAt: FieldValue.serverTimestamp() }, { merge: true })
    return true
  }
  // An earlier attempt may already have consumed at Google but failed to save its result.
  const verified = await verifyGooglePlayPurchaseToken(params)
  if (verified.valid && (permanent ? verified.acknowledgementState === 1 : verified.consumptionState === 1)) {
    await purchaseRef.set({ consumptionConfirmed: true, consumedAt: FieldValue.serverTimestamp() }, { merge: true })
    return true
  }
  return false
}

export async function POST(req: NextRequest) {
  const startTs = Date.now()

  try {
    // 1. Autenticação obrigatória do Utilizador
    const authUid = await resolveAuthenticatedUserId(req)
    const body = await req.json().catch(() => ({}))
    const { productId, purchaseToken, packageName, userId: clientUserId } = body

    const userId = authUid

    if (!userId) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Precisas de ter sessão iniciada para validar e receber a tua compra.',
          },
        },
        { status: 401 }
      )
    }

    // 2. Validação estrita do payload
    if (!productId || typeof productId !== 'string' || !purchaseToken || typeof purchaseToken !== 'string') {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_PAYLOAD',
            message: 'Os campos productId e purchaseToken são obrigatórios.',
          },
        },
        { status: 400 }
      )
    }

    if (clientUserId !== undefined && clientUserId !== userId) {
      return reject('ACCOUNT_MISMATCH', 'A compra tem de ser validada na conta que a efetuou.', 403)
    }
    const cleanProductId = productId.trim()
    const cleanToken = purchaseToken.trim()
    const cleanPackageName = (packageName && typeof packageName === 'string') ? packageName.trim() : GOOGLE_PLAY_PACKAGE_NAME
    if (cleanPackageName !== GOOGLE_PLAY_PACKAGE_NAME) {
      return reject('PACKAGE_MISMATCH', 'Aplicação não reconhecida.')
    }
    if (!cleanToken) return reject('INVALID_PAYLOAD', 'Recibo inválido.')
    const masked = maskToken(cleanToken)

    logGooglePlayEvent('GOOGLE_PLAY_PURCHASE_RECEIVED', {
      userId,
      productId: cleanProductId,
      maskedToken: masked,
    })

    // 3. Validação do Produto no Catálogo Canónico (SSOT)
    const product = getGooglePlayProductById(cleanProductId)
    if (!product) {
      logGooglePlayEvent('GOOGLE_PLAY_PURCHASE_FAILED', {
        userId,
        productId: cleanProductId,
        error: 'Produto não existe no catálogo oficial',
      })
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'PRODUCT_NOT_FOUND',
            message: `O produto «${cleanProductId}» não existe no catálogo oficial.`,
          },
        },
        { status: 404 }
      )
    }

    const permanent = product.type === 'NON_CONSUMABLE' && Boolean(product.avatarId)
    if (!permanent && (product.type !== 'CONSUMABLE' || product.acordas <= 0)) {
      return reject('UNSUPPORTED_PRODUCT', 'Este artigo ainda não está disponível para compra.')
    }

    // 4. Verificação de Idempotência PREVENTIVA (Fast-path)
    const db = getAdminFirestore()
    const purchaseDocId = getPurchaseDocId(cleanToken)
    const purchaseRef = db.collection('googlePlayPurchases').doc(purchaseDocId)

    const existingCheck = await purchaseRef.get().catch(() => null)
    if (existingCheck && existingCheck.exists && existingCheck.data()?.processed === true) {
      const prior = existingCheck.data()!
      if (prior.userId !== userId || prior.productId !== cleanProductId || prior.packageName !== cleanPackageName) {
        return reject('RECEIPT_MISMATCH', 'Este recibo não pertence à conta ou ao artigo indicado.', 403)
      }
      if (!prior.consumptionConfirmed && !await finalizeDelivery({ packageName: cleanPackageName, productId: cleanProductId, purchaseToken: cleanToken }, purchaseRef, permanent)) {
        return reject('CONSUMPTION_PENDING', 'A compra está registada. A confirmação da Google ainda está pendente. Tenta restaurar a compra.', 503)
      }
      const userDoc = await db.collection('users').doc(userId).get()
      return NextResponse.json({ success: true, alreadyProcessed: true, productId: cleanProductId,
        orderId: prior.orderId || null, acordasGranted: 0, newBalance: userDoc.exists ? extractUserCoins(userDoc.data()) : 0,
        message: 'Esta compra já foi entregue anteriormente.' })
    }

    // 5. Validação com a Google Play Developer API (Android Publisher v3)
    const googleResult = await verifyGooglePlayPurchaseToken({
      packageName: cleanPackageName,
      productId: cleanProductId,
      purchaseToken: cleanToken,
    })

    if (!googleResult.valid) {
      if (googleResult.purchaseState === 'PENDING') {
        logGooglePlayEvent('GOOGLE_PLAY_PURCHASE_PENDING', {
          userId,
          productId: cleanProductId,
          maskedToken: masked,
        })
        return NextResponse.json(
          {
            success: false,
            isPending: true,
            error: {
              code: 'PURCHASE_PENDING',
              message: 'Pagamento pendente. Assim que o Google confirmar, o conteúdo será entregue.',
            },
          },
          { status: 202 }
        )
      }

      logGooglePlayEvent('GOOGLE_PLAY_PURCHASE_FAILED', {
        userId,
        productId: cleanProductId,
        maskedToken: masked,
        error: googleResult.errorMessage || 'Falha na validação Google Play',
      })

      return NextResponse.json(
        {
          success: false,
          error: {
            code: googleResult.errorCode || 'PURCHASE_INVALID',
            message: googleResult.errorMessage || 'Não foi possível confirmar a autenticidade da compra com o Google Play.',
          },
        },
        { status: 400 }
      )
    }

    if (!receiptBelongsToAccount(googleResult.obfuscatedExternalAccountId, userId)) {
      return reject('RECEIPT_OWNER_MISMATCH', 'Não foi possível confirmar o titular da compra. Contacta o suporte.', 403)
    }
    if (googleResult.consumptionState !== 0 || googleResult.quantity !== 1) {
      return reject('RECEIPT_REVIEW_REQUIRED', 'Este recibo necessita de verificação pelo suporte antes de poder ser processado.', 409)
    }

    logGooglePlayEvent('GOOGLE_PLAY_PURCHASE_VALIDATED', {
      userId,
      productId: cleanProductId,
      maskedToken: masked,
      orderId: googleResult.orderId,
    })

    // 6. Transação Atómica no Firestore: Concessão Segura e Anti-Duplicação
    const userRef = db.collection('users').doc(userId)
    const txId = `tx_gp_${Date.now()}_${cleanProductId}`
    const userTxRef = userRef.collection('transactions').doc(txId)

    const acordasToGrant = product.acordas
    let finalNewBalance = 0
    let receiptMismatch = false
    let alreadyOwned = false

    await db.runTransaction(async (transaction: any) => {
      // 6.1. Verificação Estrita de Idempotência dentro da Transação
      const pDoc = await transaction.get(purchaseRef)
      if (pDoc.exists && pDoc.data()?.processed === true) {
        const prior = pDoc.data()
        receiptMismatch = prior.userId !== userId || prior.productId !== cleanProductId || prior.packageName !== cleanPackageName
        finalNewBalance = -1
        return
      }

      // 6.2. Leitura do perfil do utilizador
      const uDoc = await transaction.get(userRef)
      const uData = uDoc.exists ? uDoc.data() : {}
      if (permanent && !uDoc.exists) throw new Error('Perfil não encontrado para entregar o artigo.')
      if (permanent && (uData.inventory?.avatars?.includes?.(product.avatarId) || uData.unlockedAvatars?.includes?.(product.avatarId) || uData.inventory?.[product.avatarId!] > 0)) {
        alreadyOwned = true
        return
      }
      const previousBalance = extractUserCoins(uData)

      finalNewBalance = previousBalance + acordasToGrant

      // 6.3. Atualização Canónica de Saldo no Firestore
      const balancePayload = getCanonicalBalancePayload(finalNewBalance, () => FieldValue.serverTimestamp())
      if (permanent) {
        transaction.set(userRef, { inventory: { avatars: FieldValue.arrayUnion(product.avatarId!), [product.avatarId!]: 1 }, unlockedAvatars: FieldValue.arrayUnion(product.avatarId!), updatedAt: FieldValue.serverTimestamp() }, { merge: true })
      } else {
        transaction.set(userRef, balancePayload, { merge: true })
      }

      // 6.4. Registo Permanente e Exclusivo do purchaseToken
      transaction.set(purchaseRef, {
        purchaseToken: cleanToken,
        productId: cleanProductId,
        productName: product.name,
        userId,
        packageName: cleanPackageName,
        orderId: googleResult.orderId || null,
        quantity: googleResult.quantity || 1,
        purchaseState: googleResult.purchaseState,
        processed: true,
        consumptionConfirmed: false,
        acordasGranted: acordasToGrant,
        avatarGranted: product.avatarId || null,
        priceEur: product.referencePriceEur,
        createdAt: FieldValue.serverTimestamp(),
        processedAt: FieldValue.serverTimestamp(),
      })

      // 6.5. Registo no histórico de compras do utilizador
      transaction.set(userTxRef, {
        type: 'GOOGLE_PLAY_PURCHASE',
        provider: 'Google Play',
        productId: cleanProductId,
        productName: product.name,
        acordasGranted: acordasToGrant,
        avatarGranted: product.avatarId || null,
        priceEur: product.referencePriceEur,
        orderId: googleResult.orderId || null,
        status: 'Concluída',
        createdAt: FieldValue.serverTimestamp(),
      })
    })

    // Se a transação determinou que já havia sido processada por concorrência
    if (alreadyOwned) return reject('ARTICLE_ALREADY_OWNED', 'Já tens este artigo. Contacta o suporte para verificar este pagamento e eventual reembolso.', 409)
    if (receiptMismatch) return reject('RECEIPT_MISMATCH', 'Este recibo não pertence à conta ou ao artigo indicado.', 403)
    if (finalNewBalance === -1) {
      const currentReceipt = await purchaseRef.get()
      if (!currentReceipt.data()?.consumptionConfirmed && !await finalizeDelivery({ packageName: cleanPackageName, productId: cleanProductId, purchaseToken: cleanToken }, purchaseRef, permanent)) {
        return reject('CONSUMPTION_PENDING', 'A compra está registada. A confirmação da Google ainda está pendente. Tenta restaurar a compra.', 503)
      }
      logGooglePlayEvent('GOOGLE_PLAY_PURCHASE_ALREADY_PROCESSED', {
        userId,
        productId: cleanProductId,
        maskedToken: masked,
      })
      const userDoc = await userRef.get().catch(() => null)
      const curBalance = userDoc?.exists ? extractUserCoins(userDoc.data()) : 0

      return NextResponse.json({
        success: true,
        alreadyProcessed: true,
        productId: cleanProductId,
        orderId: googleResult.orderId,
        acordasGranted: 0,
        newBalance: curBalance,
        message: 'Esta compra já foi processada anteriormente.',
      })
    }

    // 7. Consumo do produto consumível na Google Play Store
    // Conforme as boas práticas, consome DEPOIS da concessão no Firestore
    {
      const confirmed = await finalizeDelivery({ packageName: cleanPackageName, productId: cleanProductId, purchaseToken: cleanToken }, purchaseRef, permanent)
      if (!confirmed) return reject('CONSUMPTION_PENDING', 'A entrega foi registada. A confirmação da Google ainda está pendente. Tenta restaurar a compra.', 503)
    }

    logGooglePlayEvent('GOOGLE_PLAY_PURCHASE_GRANTED', {
      userId,
      productId: cleanProductId,
      maskedToken: masked,
      orderId: googleResult.orderId,
      acordasGranted: acordasToGrant,
      newBalance: finalNewBalance,
      latencyMs: Date.now() - startTs,
    })

    return NextResponse.json({
      success: true,
      productId: cleanProductId,
      productName: product.name,
      orderId: googleResult.orderId,
      acordasGranted: acordasToGrant,
      newBalance: finalNewBalance,
      avatarGranted: product.avatarId || null,
      message: permanent ? `Compra concluída! ${product.name} está no teu inventário.` : `Compra concluída com sucesso! +${acordasToGrant.toLocaleString('pt-PT')} Acordas adicionadas.`,
    })
  } catch (err: any) {
    console.error('[GOOGLE_PLAY_VERIFY_ENDPOINT_EXCEPTION]', err)
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'SERVER_ERROR',
          message: 'Ocorreu um erro interno ao processar a compra. Tenta novamente.',
        },
      },
      { status: 500 }
    )
  }
}
