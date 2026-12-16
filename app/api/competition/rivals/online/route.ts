import { listLiveRivals, liveGhostsEnabled } from '@/lib/competition-ghost-live'
import { NextResponse } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { ghostsEnabled, publiclyOnlineRivals } from '@/lib/competition-ghost-staging'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
const headers = { 'Cache-Control': 'no-store' }

export async function GET() {
  if (!ghostsEnabled()&&!liveGhostsEnabled()) return NextResponse.json({error:'Não encontrado.'},{status:404,headers})
  try {
    const db=getAdminFirestore()
    const rivals=liveGhostsEnabled()?(await listLiveRivals(db)).flatMap(({ghost,availability})=>
      availability==='offline'?[]:[{name:ghost.identity.displayName,district:ghost.identity.district,status:availability}]
    ):await publiclyOnlineRivals(db)
    return NextResponse.json({rivals},{headers:{...headers,'Cache-Control':'public, s-maxage=10'}})
  } catch {
    return NextResponse.json({error:'Não foi possível consultar os rivais.'},{status:503,headers})
  }
}
