import type Stripe from 'stripe'
import { FieldValue, type DocumentReference, type Firestore } from 'firebase-admin/firestore'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { getStripeInstance, isStripeConfigured } from '@/lib/stripe'
import { matchesOfficialQuestionPayment, OFFICIAL_QUESTION_COLLECTION, OFFICIAL_QUESTION_ROUND } from '@/lib/official-question'

const purchaseType = 'official_question_publication'
const returnPath = '/loja/pergunta-oficial'
export const officialWebhookSecret = process.env.OFFICIAL_QUESTION_STRIPE_WEBHOOK_SECRET || ''
export const officialCheckoutLive = process.env.OFFICIAL_QUESTION_STRIPE_CHECKOUT === 'live'

function checkoutOrigin() {
  const mode = process.env.OFFICIAL_QUESTION_STRIPE_CHECKOUT
  const secret = process.env.STRIPE_SECRET_KEY || ''
  if (!isStripeConfigured() || !officialWebhookSecret ||
    (mode === 'live' ? !secret.startsWith('sk_live_') : mode === 'test' ?
      !secret.startsWith('sk_test_') || process.env.VERCEL_ENV === 'production' : true)) return null
  const raw = process.env.OFFICIAL_QUESTION_CHECKOUT_ORIGIN
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' || url.origin !== raw) return null
    if (mode === 'test' && ['acordaportugal.pt', 'www.acordaportugal.pt'].includes(url.hostname)) return null
    return url.origin
  } catch { return null }
}

export function canOpenOfficialCheckout(req: Request) {
  const origin = checkoutOrigin()
  if (!origin || new URL(req.url).origin !== origin ||
    req.headers.get('x-acorda-native') === '1' ||
    /capacitor|; wv\)/i.test(req.headers.get('user-agent') || '')) return false
  return true
}

export async function openOfficialCheckout(req: Request, args: {
  ref: DocumentReference; slot: DocumentReference; uid: string; revision: unknown; price: unknown
}) {
  const origin = checkoutOrigin()
  if (!origin || !canOpenOfficialCheckout(req) || req.headers.get('origin') !== origin)
    return { ok:false, status:503, message:'O pagamento nesta plataforma ainda não está disponível.' } as const
  const { ref, slot, uid, revision, price } = args
  const db: Firestore = getAdminFirestore()
  const draft = await db.runTransaction(async tx => {
    const [proposal, active] = await tx.getAll(ref, slot)
    const row = proposal.data()
    if (!row || row.uid !== uid || !row.preview || row.needsNewRevision || row.revision !== revision || row.price !== price ||
      !Number.isSafeInteger(row.price) || row.price < 1 || active.data()?.activeId !== ref.id) return null
    if (row.status === 'checkout' && row.checkoutStartedAt)
      return { revision: String(row.revision), price: Number(row.price), startedAt: Number(row.checkoutStartedAt) }
    if (row.status !== 'quoted') return null
    const startedAt = Math.floor(Date.now() / 1000)
    tx.update(ref, { status: 'checkout', checkoutStartedAt: startedAt })
    return { revision: String(row.revision), price: Number(row.price), startedAt }
  })
  if (!draft) return { ok:false, status:409, message:'A prévia mudou ou já não está disponível. Atualiza antes de continuar.' } as const
  const stripe = getStripeInstance()
  // Fixed parameters and key per immutable revision. Never create a second
  // session after the Stripe idempotency window or reuse a modified quote.
  const stored = (await ref.get()).data()
  if (stored?.revision !== draft.revision || stored?.status !== 'checkout')
    return { ok:false, status:409, message:'O estado da publicação mudou. Atualiza a lista.' } as const
  const expiresAt = draft.startedAt + 2 * 60 * 60
  const session: Stripe.Checkout.Session | null = stored?.stripeSessionId ?
    await stripe.checkout.sessions.retrieve(stored.stripeSessionId) :
    Math.floor(Date.now() / 1000) < expiresAt - 32 * 60 ?
      await stripe.checkout.sessions.create({
        mode:'payment', payment_method_types:['card'], expires_at:expiresAt,
        client_reference_id:draft.revision, success_url:origin + returnPath + '?pagamento=confirmar',
        cancel_url:origin + returnPath + '?pagamento=interrompido',
        metadata:{ feature:purchaseType, proposal:ref.id, revision:draft.revision },
        line_items:[{ quantity:1, price_data:{ currency:'eur', unit_amount:draft.price,
          product_data:{ name:'A Tua Pergunta Oficial', description:'Publicação de uma pergunta revista na ronda da comunidade do Acorda Portugal.' } } }],
      }, { idempotencyKey:'official-question-' + draft.revision }) : null
  if (session) {
    await db.runTransaction(async tx => {
      const row = (await tx.get(ref)).data()
      if (row?.status === 'checkout' && row.revision === draft.revision && !row.stripeSessionId)
        tx.update(ref, { stripeSessionId:session.id })
    })
    if (session.status === 'complete' || session.status === 'expired') await settleOfficialCheckout(session)
  }
  if (!session?.url || session.status !== 'open')
    return { ok:false, status:409, message:'A sessão terminou. Atualiza para veres o estado da publicação.' } as const
  return { ok:true, url:session.url } as const
}

export async function settleOfficialCheckout(session: Stripe.Checkout.Session) {
  if (session.livemode !== officialCheckoutLive || session.metadata?.feature !== purchaseType) return
  const proposal = session.metadata.proposal
  const revision = session.metadata.revision
  if (!/^[\w-]{20,128}$/.test(proposal ?? '') || !/^[a-f0-9-]{36}$/.test(revision ?? '') ||
    revision !== session.client_reference_id) return
  const db: Firestore = getAdminFirestore()
  const ref = db.collection(OFFICIAL_QUESTION_COLLECTION).doc(proposal)
  const publicRef = db.collection(OFFICIAL_QUESTION_ROUND).doc(proposal)
  const receipt = db.collection('officialQuestionReceipts').doc(session.id)
  await db.runTransaction(async tx => {
    const [p, prior] = await tx.getAll(ref, receipt)
    const row = p.data()
    if (prior.exists || !row || row.status !== 'checkout' || row.revision !== revision ||
      (row.stripeSessionId && row.stripeSessionId !== session.id)) return
    if (session.status === 'expired' && session.payment_status === 'unpaid') {
      // The verified provider says this session cannot charge. A reviewer
      // must issue a new revision before any new payment.
      tx.update(ref, { status:'quoted', checkoutStartedAt:null, stripeSessionId:null, needsNewRevision:true })
      return
    }
    if (!row.preview || !matchesOfficialQuestionPayment({
      mode:session.mode, status:session.status, paymentStatus:session.payment_status, currency:session.currency,
      amount:session.amount_total, quotedCents:row.price, reference:session.client_reference_id, revision,
    })) throw new Error('Invalid settlement')
    const slot = db.collection('officialQuestionSlots').doc(row.uid)
    const active = await tx.get(slot)
    if (active.data()?.activeId !== ref.id) throw new Error('Missing active proposal')
    const at = FieldValue.serverTimestamp()
    tx.create(receipt, { proposal, revision, uid:row.uid, amount:row.price, currency:'eur', live:session.livemode, createdAt:at })
    tx.create(publicRef, { ...row.preview, uid:row.uid, alias:row.alias, responses:0, correct:0, publishedAt:at })
    tx.update(ref, { status:'published', publishedAt:at, stripeSessionId:session.id })
    tx.set(slot, { activeId:null }, { merge:true })
  })
}
