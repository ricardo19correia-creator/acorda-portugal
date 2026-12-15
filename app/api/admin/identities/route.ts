import { NextResponse } from 'next/server'
import { FieldPath } from 'firebase-admin/firestore'
import { verifyAdminRequest } from '@/lib/admin-auth'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { lookupRegistrations,isRegistered } from '@/lib/account-registration'
import { isArenaHuman } from '@/lib/arena-ranking-source'
export const dynamic='force-dynamic'
const json=(data:any,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
export async function GET(req:Request){
  const auth=await verifyAdminRequest(req)
  if(!auth.authorized)return json({error:auth.error},auth.status)
  try{
    const p=new URL(req.url).searchParams,db=getAdminFirestore()
    const source=p.get('source')==='publicProfiles'?'publicProfiles':'users'
    const cursor=p.get('cursor')||'',search=(p.get('q')||'').trim().toLowerCase(),filter=p.get('status')||'all'
    let query=db.collection(source).orderBy(FieldPath.documentId()).limit(100)
    if(cursor)query=query.startAfter(cursor)
    const snap=await query.get()
    const ids:string[]=snap.docs.map((d:any)=>d.id)
    const registration=await lookupRegistrations(ids)
    const deleted=await Promise.all(ids.map(uid=>db.collection('deleted_accounts').doc(uid).get()))
    const rows=snap.docs.map((d:any,i:number)=>{
      const v=d.data(),account=registration.get(d.id)!
      const eligible=isRegistered(account)&&isArenaHuman(d.id,v)&&!v.mergedIntoUid&&!deleted[i].exists
      return {uid:d.id,name:String(v.displayName||v.name||v.username||'Jogador'),district:String(v.district||v.region||''),account,eligible,source,reason:deleted[i].exists?'Conta eliminada':v.mergedIntoUid?'Perfil fundido':!isArenaHuman(d.id,v)?'Perfil automático':!isRegistered(account)?'Registo não elegível':'Registo válido'}
    })
    const counts={google:0,password:0,both:0,federated:0,missing:0,unsupported:0,disabled:0,eligible:0}
    for(const row of rows){counts[row.account.status as keyof typeof counts]++;if(row.eligible)counts.eligible++}
    const matches=rows.filter((r:any)=>(!search||[r.name,r.uid,r.account.email||'',r.district].some(v=>v.toLowerCase().includes(search)))&&(filter==='all'||(filter==='excluded'?!r.eligible:r.account.status===filter)))
    return json({success:true,rows:matches,counts,scanned:rows.length,nextCursor:snap.size===100?ids[ids.length-1]:null,updatedAt:new Date().toISOString()})
  }catch{return json({error:'Não foi possível verificar as contas no Firebase. Nenhuma conta foi alterada.'},503)}
}
