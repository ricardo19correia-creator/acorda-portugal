import { NextResponse } from 'next/server'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { resolveAccountIdentity } from '@/lib/account-identity'
import { updatePlayerIdentity, playerIdentityError } from '@/lib/player-identity-server'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store, max-age=0', Vary: 'Authorization, Cookie' }

/** Return only the currently authenticated player's canonical Firebase identity. */
export async function GET(req: Request) {
  const identity = await verifyPlayerSession(req)
  if (!identity) return NextResponse.json({ error: 'Não foi possível confirmar a sessão.' }, { status: 401, headers })
  return NextResponse.json(
    resolveAccountIdentity(identity.uid, identity.email, identity.emailVerified, identity.providers || []),
    { headers },
  )
}

/** Price, ownership and balance are checked in the same authenticated server transaction. */
export async function POST(req: Request) {
  const identity = await verifyPlayerSession(req)
  if (!identity) return NextResponse.json({ error: 'Não foi possível confirmar a sessão.' }, { status: 401, headers })
  try {
    const input = await req.json().catch(() => null)
    if (!input || typeof input !== 'object' || Array.isArray(input)) return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400, headers })
    const saved = await updatePlayerIdentity(req, { uid: identity.uid, name: identity.name }, input)
    return NextResponse.json({ ok: true, identity: saved }, { headers })
  } catch (error) {
    const failure = playerIdentityError(error)
    return NextResponse.json({ error: failure.message }, { status: failure.status, headers })
  }
}
