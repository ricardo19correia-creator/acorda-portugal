import { NextResponse } from 'next/server'
import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { canOpenOfficialCheckout, openOfficialCheckout } from '@/lib/official-question-checkout'
import {
  cleanQuestionText, officialQuestionSource, officialQuestionAnswer,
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
    const [mine, round] = await Promise.all([
      db.collection(requests).where('uid', '==', me.uid).limit(100).get(),
      db.collection(questions).orderBy('publishedAt', 'desc').limit(20).get(),
    ])
    const roundCounts = new Map(round.docs.map(d => [d.id, d.data()]))
    const items = mine.docs.map(d => {
      const row = d.data()
      const counts = roundCounts.get(d.id)
      return { id: d.id, idea: row.idea, status: row.status, revision: row.revision ?? null,
        preview: row.preview ?? null, needsNewRevision: row.needsNewRevision === true, price: row.price ?? null, alias: row.alias ?? '',
        reason: row.reason ?? null, createdAt: row.createdAt?.toMillis?.() ?? 0,
        responses: counts?.responses ?? null, correct: counts?.correct ?? null }
    }).sort((a, b) => b.createdAt - a.createdAt)
    // Older published contributions also retain their individual live statistics.
    const missing = items.filter(q => q.status === 'published' && q.responses === null).slice(0, 20)
    if (missing.length) {
      const records = await db.getAll(...missing.map(q => db.collection(questions).doc(q.id)))
      for (let i = 0; i < missing.length; i++) {
        const d = records[i].data()
        if (d) Object.assign(missing[i], { responses: d.responses ?? 0, correct: d.correct ?? 0 })
      }
    }
    const play = round.docs.filter(d => d.data().uid !== me.uid)
    const votes = play.length ? await db.getAll(...play.map(d => d.ref.collection('answers').doc(me.uid))) : []
    return json({
      price, checkoutAvailable: canOpenOfficialCheckout(req),
      items,
      round: play.map((d, i) => {
        const q = d.data()
        const vote = votes[i]?.data()
        return { id: d.id, question: q.question, options: q.options, imagePath: q.imagePath, alias: q.alias,
          answer: vote ? { chosen: vote.chosen, right: q.correctIndex, explanation: q.explanation, source: q.source } : null }
      }),
    })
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
  try {
    const db: Firestore = getAdminFirestore()
    const userRef = db.collection('users').doc(me.uid)
    const slot = db.collection('officialQuestionSlots').doc(me.uid)
    if (body.action === 'submit') {
      const idea = cleanQuestionText(body.idea, 20, 600)
      const source = body.source ? officialQuestionSource(body.source) : ''
      const alias = body.alias ? cleanQuestionText(body.alias, 2, 24) : ''
      if (!idea || source === null || alias === null || (alias && !/^[\p{L}\p{N} _.\-]+$/u.test(alias)))
        return fail('Escreve uma ideia entre 20 e 600 caracteres. Usa um nome público simples e uma fonte HTTPS, se indicares uma.')
      const ref = db.collection(requests).doc()
      const result = await db.runTransaction(async tx => {
        const [current, user] = await tx.getAll(slot, userRef)
        if (!user.exists) return 'no_account'
        const record = current.data()
        if (record?.activeId) return 'active'
        if ((record?.lastSubmitAt ?? 0) > Date.now() - 24 * 60 * 60 * 1000) return 'limit'
        tx.create(ref, { uid: me.uid, idea, source, alias, status: 'submitted', createdAt: FieldValue.serverTimestamp() })
        tx.set(slot, { activeId: ref.id, lastSubmitAt: Date.now() }, { merge: true })
        return 'ok'
      })
      return result === 'ok' ? json({ id: ref.id }, 201) :
        fail(result === 'active' ? 'Já tens uma proposta em curso.' : result === 'limit' ? 'Podes enviar uma proposta por dia.' : 'Conclui primeiro o teu perfil no jogo.', 409)
    }
    if (!isId(body.id)) return fail('Pergunta inválida.')
    const ref = db.collection(requests).doc(body.id)
    const publicRef = db.collection(questions).doc(body.id)
    if (body.action === 'checkout') {
      const result = await openOfficialCheckout(req, { ref, slot, uid: me.uid, revision: body.revision, price: body.price })
      return result.ok ? json({ url: result.url }) : fail(result.message, result.status)
    }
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
    if (body.action === 'answer') {
      const vote = publicRef.collection('answers').doc(me.uid)
      const result = await db.runTransaction(async tx => {
        const [d, prior] = await tx.getAll(publicRef, vote)
        const q = d.data()
        if (!q || q.uid === me.uid) return null
        const answer = officialQuestionAnswer({ pick: body.pick, correctIndex: q.correctIndex, prior: prior.data()?.chosen ?? null })
        if (!answer) return null
        if (answer.fresh) {
          tx.create(vote, { chosen: answer.chosen, createdAt: FieldValue.serverTimestamp() })
          tx.update(publicRef, { responses: FieldValue.increment(1), correct: FieldValue.increment(answer.correct ? 1 : 0) })
        }
        return { chosen: answer.chosen, right: q.correctIndex, explanation: q.explanation, source: q.source }
      })
      return result ? json({ answer: result }) : fail('Não é possível responder a esta pergunta.', 409)
    }
    return fail('Ação inválida.')
  } catch { return fail('Não foi possível concluir o pedido. Tenta novamente.', 503) }
}
