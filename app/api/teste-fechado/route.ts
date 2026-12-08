import { createHash } from 'node:crypto'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { CLOSED_TEST_COLLECTION, CLOSED_TEST_CONSENT_VERSION, normalizeTesterEmail } from '@/lib/closed-test'

export const runtime = 'nodejs'
const headers = { 'Cache-Control': 'no-store' }

// A bounded, instance-level anti-abuse guard. No IP addresses are persisted.
const attempts = new Map<string, { count: number; expires: number }>()
function allowed(req: Request) {
  const ip = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
    || req.headers.get('x-real-ip')?.trim()
  if (!ip) return true
  const now = Date.now()
  if (attempts.size >= 3000) {
    for (const [key, value] of attempts) if (value.expires <= now) attempts.delete(key)
    if (attempts.size >= 3000 && !attempts.has(ip)) return false
  }
  const value = attempts.get(ip)
  if (!value || value.expires <= now) {
    attempts.set(ip, { count: 1, expires: now + 60_000 })
    return true
  }
  if (value.count >= 8) return false
  value.count++
  return true
}

export async function POST(req: Request) {
  if (!allowed(req)) return Response.json({ error: 'Demasiadas tentativas. Aguarda um minuto e volta a tentar.' }, { status: 429, headers })
  try {
    if (!req.headers.get('content-type')?.includes('application/json')) {
      return Response.json({ error: 'Pedido inválido.' }, { status: 415, headers })
    }
    const reader = req.body?.getReader()
    if (!reader) return Response.json({ error: 'Pedido inválido.' }, { status: 400, headers })
    const decoder = new TextDecoder()
    let raw = ''
    let bytes = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > 2048) {
        await reader.cancel()
        return Response.json({ error: 'Pedido demasiado longo.' }, { status: 413, headers })
      }
      raw += decoder.decode(value, { stream: true })
    }
    raw += decoder.decode()
    let body
    try { body = JSON.parse(raw) } catch {
      return Response.json({ error: 'Pedido inválido.' }, { status: 400, headers })
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return Response.json({ error: 'Pedido inválido.' }, { status: 400, headers })
    }
    if (body.website) return Response.json({ ok: true }, { headers })
    const email = normalizeTesterEmail(body.email)
    if (!email || body.android !== true || body.commitment !== true || body.consent !== true) {
      return Response.json({ error: 'Confirma o email e todas as condições de participação.' }, { status: 400, headers })
    }
    const db: FirebaseFirestore.Firestore = getAdminFirestore()
    const id = createHash('sha256').update(email).digest('hex')
    const ref = db.collection(CLOSED_TEST_COLLECTION).doc(id)
    const now = new Date().toISOString()
    await db.runTransaction(async (tx: FirebaseFirestore.Transaction) => {
      const snapshot = await tx.get(ref)
      if (!snapshot.exists) {
        tx.create(ref, {
          email, status: 'pending', createdAt: now, updatedAt: now,
          android: true, commitment: true, consent: true, consentVersion: CLOSED_TEST_CONSENT_VERSION,
        })
      }
    })
    // Identical response for existing and new registrations; prevents email enumeration.
    return Response.json({ ok: true }, { headers })
  } catch {
    console.error('[closed-test] Registration could not be saved.')
    return Response.json({ error: 'Não foi possível guardar a inscrição. Tenta novamente daqui a pouco.' }, { status: 503, headers })
  }
}
