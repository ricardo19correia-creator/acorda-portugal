import { NextResponse } from 'next/server'
import { verifyAdminRequest, recordAdminAuditLog } from '@/lib/admin-auth'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { readVirtualRoster, changeVirtualRoster } from '@/lib/virtual-opponents'
export const dynamic='force-dynamic'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store'}
export async function GET(req:Request){
  const auth=await verifyAdminRequest(req)
  if(!auth.authorized)return NextResponse.json({error:auth.error},{status:auth.status,headers})
  try{const roster=await readVirtualRoster(getAdminFirestore());return NextResponse.json({success:true,...roster},{headers})}
  catch{return NextResponse.json({error:'Não foi possível consultar os adversários virtuais.'},{status:500,headers})}
}
export async function POST(req:Request){
  const auth=await verifyAdminRequest(req)
  if(!auth.authorized || !auth.adminUser)return NextResponse.json({error:auth.error},{status:auth.status,headers})
  try{
    const body=await req.json()
    const roster=await changeVirtualRoster(getAdminFirestore(),body)
    await recordAdminAuditLog({adminUid:auth.adminUser.uid,adminEmail:auth.adminUser.email,action:'virtual_'+body.action,
      entity:'virtualOpponent',entityId:String(body.id||'roster-v2'),status:'SUCCESS'})
    return NextResponse.json({success:true,...roster},{headers})
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Operação indisponível.'},{status:400,headers})}
}
