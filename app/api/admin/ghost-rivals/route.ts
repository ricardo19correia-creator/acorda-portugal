import { changeLiveRivals, listLiveRivals, liveGhostsEnabled } from '@/lib/competition-ghost-live'
import { NextResponse } from 'next/server'
import { verifyAdminRequest } from '@/lib/admin-auth'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { changeStagedGhost, ghostsAdminEnabled, listStagedGhosts } from '@/lib/competition-ghost-staging'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Authorization' } })

async function handle(request: Request, write: boolean) {
  const live=liveGhostsEnabled()
  if (!live&&!ghostsAdminEnabled()) return json({ error: 'Não encontrado.' }, 404)
  const owner = await verifyAdminRequest(request)
  if (!owner.authorized || !owner.verifiedUid) return json({ error: owner.error || 'Não autorizado.' }, owner.status)
  try {
    const db = getAdminFirestore()
    if(live){
      if(write)await changeLiveRivals(db,owner.verifiedUid,await request.json())
      return json({live:true,rivals:(await listLiveRivals(db)).map(({ghost,economy,availability})=>({...ghost,economy,availability}))})
    }
    if (write) await changeStagedGhost(db, owner.verifiedUid, await request.json())
    return json({ rivals: await listStagedGhosts(db) })
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    return json({ error: /^(Nome,|Já existe|Limite de|Rival não|Operação inválida)/.test(message)
      ? message : 'Não foi possível concluir no piloto.' }, 400)
  }
}
export const GET = (request: Request) => handle(request, false)
export const POST = (request: Request) => handle(request, true)
