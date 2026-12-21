import { NextResponse } from 'next/server'
import type { Firestore } from 'firebase-admin/firestore'
import { verifyAdminRequest } from '@/lib/admin-auth'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { registerFutureResult, FutureResultError } from '@/lib/future-ranking-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store'}
export async function POST(request:Request) {
  const auth=await verifyAdminRequest(request)
  if(!auth.authorized)return NextResponse.json({error:auth.error},{status:auth.status,headers})
  if(process.env.FUTURE_DAILY_ENABLED!=='1')return NextResponse.json({error:'O modo ainda não está ativo.'},{status:409,headers})
  try{
    const body=await request.json().catch(()=>null)
    return NextResponse.json(await registerFutureResult(getAdminFirestore() as Firestore,body,Date.now(),auth.verifiedUid),{headers})
  }catch(error){
    if(error instanceof FutureResultError)return NextResponse.json({error:error.message},{status:error.status,headers})
    console.error('[FUTURE RESULTS] Could not publish result')
    return NextResponse.json({error:'Não foi possível registar o resultado.'},{status:503,headers})
  }
}
