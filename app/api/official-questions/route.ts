import { NextResponse } from 'next/server'
import type { Firestore } from 'firebase-admin/firestore'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import {
  OFFICIAL_QUESTION_COLLECTION as requests, OFFICIAL_QUESTION_ROUND as questions, OFFICIAL_QUESTION_PRICE_CENTS as price,
} from '@/lib/official-question'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
const fail = (error: string, status = 400) => json({ error }, status)
const isId = (id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{20,128}$/.test(id)

export async function GET(req: Request) {
  if (process.env.NEXT_PUBLIC_OFFICIAL_QUESTIONS_ENABLED !== '1') return fail('Ainda não disponível.', 404)
  const me = await verifyPlayerSession(req)
  if (!me || me.anonymous) return fail('Inicia sessão para continuar.', 401)
  try {
    const db: Firestore = getAdminFirestore()
    const mine = await db.collection(requests).where('uid', '==', me.uid).limit(100).get()
    const items = mine.docs.map(d => {
      const row = d.data()
      return { id: d.id, idea: row.idea, status: row.status, revision: row.revision ?? null,
        preview: row.preview ?? null, needsNewRevision: row.needsNewRevision === true, price: row.price ?? null, alias: row.alias ?? '',
        reason: row.reason ?? null, createdAt: row.createdAt?.toMillis?.() ?? 0,
        responses: null as number | null, correct: null as number | null }
    }).sort((a, b) => b.createdAt - a.createdAt)
    // Only the owner's earlier published contributions are consultable.
    const published = items.filter(q => q.status === 'published')
    if (published.length) {
      const records = await db.getAll(...published.map(q => db.collection(questions).doc(q.id)))
      for (let i = 0; i < published.length; i++) {
        const d = records[i].data()
        if (d) Object.assign(published[i], { responses: d.responses ?? 0, correct: d.correct ?? 0 })
      }
    }
    return json({ price, checkoutAvailable: false, items, round: [] })
  } catch { return fail('Não foi possível carregar as perguntas. Tenta novamente.', 503) }
}

export async function POST(req: Request) {
  if (process.env.NEXT_PUBLIC_OFFICIAL_QUESTIONS_ENABLED !== '1') return fail('Ainda não disponível.', 404)
  const me = await verifyPlayerSession(req)
  if (!me || me.anonymous) return fail('Inicia sessão para continuar.', 401)
  const raw = await req.text().catch(() => '')
  if (raw.length > 5000) return fail('Pedido demasiado longo.', 413)
  let body: Record<string, unknown>
  try { const data = JSON.parse(raw); if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('Pedido inválido.'); body = data }
  catch { return fail('Pedido inválido.') }
  // Preserve previous requests and their settlement/history, but never start
  // another submission, checkout or community round from the retired feature.
  if (body.action === 'submit' || body.action === 'checkout' || body.action === 'answer') return fail('A criação de perguntas oficiais já não está disponível na loja.', 410)
  try {
    const db: Firestore = getAdminFirestore()
    const slot = db.collection('officialQuestionSlots').doc(me.uid)
    if (!isId(body.id)) return fail('Pergunta inválida.')
    const ref = db.collection(requests).doc(body.id)
    if (body.action === 'cancel') {
      const result = await db.runTransaction(async tx => {
        const [d, currentSlot] = await tx.getAll(ref, slot)
        const row = d.data()
        if (!row || row.uid !== me.uid) return { code: 'missing' } as const
        if (row.status !== 'submitted' && row.status !== 'quoted') return { code: 'changed' } as const
        tx.update(ref, { status: 'cancelled' })
        if (currentSlot.data()?.activeId === ref.id) tx.set(slot, { activeId: null }, { merge: true })
        return { code: 'ok' } as const
      })
      if (result.code === 'ok') return json(result)
      if (result.code === 'missing') return fail('Pergunta não encontrada.', 404)
      return fail('A prévia mudou ou já não está disponível. Atualiza antes de continuar.', 409)
    }
    return fail('Ação inválida.')
  } catch { return fail('Não foi possível concluir o pedido. Tenta novamente.', 503) }
}
