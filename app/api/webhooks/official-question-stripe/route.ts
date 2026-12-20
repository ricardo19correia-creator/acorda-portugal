import { NextResponse } from 'next/server'
import { getStripeInstance } from '@/lib/stripe'
import { officialWebhookSecret, settleOfficialCheckout } from '@/lib/official-question-checkout'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(req: Request) {
  const signature = req.headers.get('stripe-signature')
  if (!officialWebhookSecret || !signature) return NextResponse.json({ ok:false }, { status:400 })
  let event
  try { event = getStripeInstance().webhooks.constructEvent(await req.text(), signature, officialWebhookSecret) }
  catch { return NextResponse.json({ ok:false }, { status:400 }) }
  try {
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.expired')
      await settleOfficialCheckout(event.data.object)
    return NextResponse.json({ ok:true })
  } catch { return NextResponse.json({ ok:false }, { status:503 }) }
}
