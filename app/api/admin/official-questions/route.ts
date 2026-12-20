import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { verifyAdminRequest } from '@/lib/admin-auth'
import { cleanQuestionText, officialQuestionPreview, OFFICIAL_QUESTION_COLLECTION as requests, OFFICIAL_QUESTION_PRICE_CENTS as price } from '@/lib/official-question'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
const fail = (error: string, status = 400) => json({ error }, status)

export async function GET(req: Request) {
  if (process.env.NEXT_PUBLIC_OFFICIAL_QUESTIONS_ENABLED !== '1') return fail('Ainda não disponível.', 404)
  const admin = await verifyAdminRequest(req)
  if (!admin.authorized) return fail(admin.error || 'Acesso reservado.', admin.status)
  try {
    const snapshot = await (getAdminFirestore() as Firestore).collection(requests).where('status', 'in', ['submitted', 'quoted', 'checkout']).limit(100).get()
    return json({
      price, items: snapshot.docs.map(d => {
        const a = d.data()
        return { id: d.id, idea: a.idea, source: a.source, alias: a.alias, status: a.status,
          revision: a.revision ?? null, preview: a.preview ?? null, createdAt: a.createdAt?.toMillis?.() ?? 0 }
      }).sort((a, b) => a.createdAt - b.createdAt),
    })
  } catch { return fail('Não foi possível carregar as propostas.', 503) }
}

export async function POST(req: Request) {
  if (process.env.NEXT_PUBLIC_OFFICIAL_QUESTIONS_ENABLED !== '1') return fail('Ainda não disponível.', 404)
  const admin = await verifyAdminRequest(req)
  if (!admin.authorized || !admin.adminUser) return fail(admin.error || 'Acesso reservado.', admin.status)
  const raw = await req.text().catch(() => '')
  if (raw.length > 8000) return fail('Pedido demasiado longo.', 413)
  let body: Record<string, unknown>
  try { const data = JSON.parse(raw); if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('Pedido inválido.'); body = data }
  catch { return fail('Pedido inválido.') }
  if (typeof body.id !== 'string' || !/^[a-zA-Z0-9_-]{20,128}$/.test(body.id)) return fail('Proposta inválida.')
  const quote = body.action === 'quote' ? officialQuestionPreview(body) : null
  const reason = body.action === 'reject' ? cleanQuestionText(body.reason, 8, 250) : null
  if (!quote && !reason) return fail('Para enviar uma prévia, preenche a pergunta, quatro opções distintas, a resposta, uma explicação e a ligação HTTPS da fonte. Para recusar, indica o motivo.')
  const revision = randomUUID()
  const actor = admin.adminUser.uid
  try {
    const db: Firestore = getAdminFirestore()
    const ref = db.collection(requests).doc(body.id)
    const changed = await db.runTransaction(async tx => {
      const row = (await tx.get(ref)).data()
      if (!row || !['submitted', 'quoted'].includes(row.status) ||
        (row.revision ?? null) !== (body.revision ?? null)) return false
      const slot = db.collection('officialQuestionSlots').doc(row.uid)
      const activeId = (await tx.get(slot)).data()?.activeId
      if (activeId !== ref.id) return false
      const at = FieldValue.serverTimestamp()
      if (quote) tx.update(ref, { status: 'quoted', preview: quote, revision, price, needsNewRevision: false, reviewedAt: at, reviewerUid: actor })
      else {
        tx.update(ref, { status: 'rejected', reason, reviewedAt: at, reviewerUid: actor })
        tx.set(slot, { activeId: null }, { merge: true })
      }
      tx.create(db.collection('officialQuestionReviewHistory').doc(revision), {
        questionId: ref.id, action: body.action, actorUid: actor, createdAt: at,
      })
      return true
    })
    return changed ? json({ ok: true }) : fail('A proposta mudou. Atualiza a lista.', 409)
  } catch { return fail('Não foi possível guardar a revisão.', 503) }
}
