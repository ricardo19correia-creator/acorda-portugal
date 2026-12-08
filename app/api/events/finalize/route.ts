import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminRequest } from '@/lib/admin-auth'
import { finalizeEndedEvent } from '@/lib/events-finalization'
export const dynamic = 'force-dynamic'
export async function POST(request: NextRequest) {
  const identity=await verifyAdminRequest(request)
  const secret=process.env.CRON_SECRET||process.env.ADMIN_CRON_SECRET
  if(!identity.authorized&&(!secret||request.headers.get('x-events-cron-secret')!==secret))
    return NextResponse.json({error:'Não autorizado para encerrar o evento.'},{status:401})
  const body=await request.json().catch(()=>({}))
  return finalizeEndedEvent(body,identity)
}
