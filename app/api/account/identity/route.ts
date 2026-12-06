import { NextResponse } from 'next/server'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { resolveAccountIdentity } from '@/lib/account-identity'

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
