import { NextResponse } from 'next/server'
import { verifyAdminRequest } from '@/lib/admin-auth'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { FieldValue } from 'firebase-admin/firestore'
import { readGameServiceSettings, clearGameServiceCache } from '@/lib/admin-game-settings'
export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store'}
export async function GET(req:Request){
  const a=await verifyAdminRequest(req);if(!a.authorized)return NextResponse.json({error:a.error},{status:a.status,headers})
  try{return NextResponse.json({success:true,settings:await readGameServiceSettings()},{headers})}catch{return NextResponse.json({error:'Configuração indisponível.'},{status:503,headers})}
}
export async function POST(req:Request){
  const a=await verifyAdminRequest(req);if(!a.authorized||!a.adminUser)return NextResponse.json({error:a.error},{status:a.status,headers})
  try{
    const body=await req.json(),s=body.settings||{},change:Record<string,any>={}
    if(body.emergencyAction){
      switch(body.emergencyAction){
        case 'KILL_MULTIPLAYER':Object.assign(change,{multiplayerEnabled:false,duelsEnabled:false,matchmakingEnabled:false});break
        case 'ENABLE_MAINTENANCE':change.maintenanceMode=true;break
        case 'DISABLE_MAINTENANCE':change.maintenanceMode=false;break
        case 'RESTORE_ALL':Object.assign(change,{maintenanceMode:false,multiplayerEnabled:true,duelsEnabled:true,matchmakingEnabled:true});break
        default:return NextResponse.json({error:'Ação não suportada.'},{status:400,headers})
      }
    }else{
      for(const field of ['maintenanceMode','multiplayerEnabled','duelsEnabled','matchmakingEnabled'])if(typeof s[field]==='boolean')change[field]=s[field]
      if(typeof s.maintenanceMessage==='string'&&s.maintenanceMessage.trim())change.maintenanceMessage=s.maintenanceMessage.trim().slice(0,500)
    }
    if(!Object.keys(change).length)return NextResponse.json({error:'Sem alterações válidas.'},{status:400,headers})
    const db=getAdminFirestore(),ref=db.collection('adminSettings').doc('global'),audit=db.collection('adminAuditLogs').doc()
    await db.runTransaction(async(tx:any)=>{
      const previous=(await tx.get(ref)).data()||{}
      tx.set(ref,{...change,updatedAt:FieldValue.serverTimestamp()},{merge:true})
      tx.create(audit,{id:audit.id,timestamp:new Date().toISOString(),adminUid:a.adminUser!.uid,adminEmail:a.adminUser!.email,action:'GLOBAL_SETTINGS_UPDATED',entity:'GLOBAL_SETTINGS',entityId:'global',previousValue:Object.fromEntries(Object.keys(change).map(k=>[k,previous[k]??null])),newValue:change,status:'SUCCESS'})
    })
    clearGameServiceCache()
    return NextResponse.json({success:true,message:'Configurações aplicadas. Novas partidas serão afetadas após a atualização do estado.',settings:await readGameServiceSettings()},{headers})
  }catch{return NextResponse.json({error:'Não foi possível aplicar configurações.'},{status:500,headers})}
}
