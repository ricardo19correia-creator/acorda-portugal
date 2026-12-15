import { NextResponse } from 'next/server'
import { verifyAdminRequest } from '@/lib/admin-auth'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { lookupRegistrations } from '@/lib/account-registration'
import { readArenaRanking } from '@/lib/arena-ranking-source'
import { FieldPath, FieldValue } from 'firebase-admin/firestore'
import { deleteUserCompletely } from '@/lib/account-deletion'
import { adminPlayer,adminGame,adminTransaction,adminDate,validAdminUid,mutateAdminPlayer,AdminControlError } from '@/lib/admin-player-control'
import { VERIFIED_PRESENCE_COLLECTION,filterActiveRealPlayers } from '@/lib/presence-core'
import { COROA_EVENT_ID } from '@/lib/events-service'

export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store, max-age=0'}
const json=(data:any,status=200)=>NextResponse.json(data,{status,headers})
export async function GET(req:Request){
  const auth=await verifyAdminRequest(req);if(!auth.authorized)return json({error:auth.error},auth.status)
  try{
    const params=new URL(req.url).searchParams,db=getAdminFirestore(),uid=params.get('uid')
    if(uid){
      if(!validAdminUid(uid))return json({error:'UID inválido.'},400)
      const ref=db.collection('users').doc(uid)
      const [profile,presence,games,txs,mission,event]=await Promise.all([
        ref.get(),db.collection(VERIFIED_PRESENCE_COLLECTION).doc(uid).get(),
        ref.collection('match_rewards').orderBy('processedAt','desc').limit(20).get(),
        ref.collection('transactions').orderBy('createdAt','desc').limit(30).get(),
        db.collection('dailyMissionProgress').doc(uid).get(),
        db.collection('events').doc(COROA_EVENT_ID).collection('participants').doc(uid).get(),
      ])
      if(!profile.exists)return json({error:'Jogador não encontrado.'},404)
      const authAccount=await lookupRegistrations([uid]).then(m=>m.get(uid)).catch(()=>null)
      const active=filterActiveRealPlayers([presence.data()]).players[0]
      const e=event.data(), m=mission.data()
      return json({success:true,player:adminPlayer(uid,profile.data()),authAccount,presence:active?{activity:active.activity,lastSeen:active.lastSeen,gameId:active.currentGameId}:null,
        games:games.docs.map((d:any)=>adminGame(d.id,d.data())),transactions:txs.docs.map((d:any)=>adminTransaction(d.id,d.data())),
        event:e?{points:Number(e.eventPoints||0),matches:Number(e.countedMatches||0),lastPlayedAt:adminDate(e.lastPlayedAt)}:null,
        mission:m?{date:m.date||null,updatedAt:adminDate(m.updatedAt)}:null})
    }
    const search=(params.get('q')||'').trim().toLocaleLowerCase('pt-PT'),district=params.get('district')||'all',status=params.get('status')||'all'
    const limit=Math.min(100,Math.max(10,Math.floor(Number(params.get('limit'))||50)))
    let cursor=params.get('cursor')||'',more=true
    const players:any[]=[]
    // Scan bounded pages with an exact cursor; never silently truncate a search to the first 100 profiles.
    for(let i=0;i<10&&players.length<limit&&more;i++){
      let q=db.collection('users').orderBy(FieldPath.documentId()).limit(100)
      if(cursor)q=q.startAfter(cursor)
      const snap=await q.get()
      more=snap.size===100
      for(const d of snap.docs){
        cursor=d.id
        if(d.data()?.mergedIntoUid)continue
        const p=adminPlayer(d.id,d.data())
        if(search&&![p.displayName,p.username,p.email,p.uid].some(v=>v.toLocaleLowerCase('pt-PT').includes(search)))continue
        if(district!=='all'&&p.district!==district)continue
        players.push(p)
        if(players.length===limit){more=true;break}
      }
    }
    // The admin panel must not imply that an active Firestore document is a
    // verified ranked account. Report exact Auth and public ranking membership.
    const [registrations,ranking]=await Promise.all([
      lookupRegistrations(players.map(p=>p.uid)).catch(()=>null),
      readArenaRanking(db).catch(()=>null),
    ])
    const ranked=new Set(ranking?.players.map(p=>p.uid)||[])
    const checkedPlayers=players.map(p=>({
      ...p,
      accountStatus:registrations?.get(p.uid)?.status==='missing'?'ORPHANED':p.accountStatus,
      registrationStatus:registrations?.get(p.uid)?.status||'unavailable',
      rankingStatus:ranked.has(p.uid)?'INCLUDED':!ranking||ranking.partial?'UNKNOWN':'EXCLUDED',
    })).filter(p=>status==='all'||p.accountStatus===status)
    return json({success:true,players:checkedPlayers,totalCount:checkedPlayers.length,nextCursor:more&&cursor?cursor:null})
  }catch{ return json({error:'Não foi possível consultar os jogadores.'},503) }
}
export async function POST(req:Request){
  const auth=await verifyAdminRequest(req);if(!auth.authorized||!auth.adminUser)return json({error:auth.error},auth.status)
  try{
    const {action,targetUid,data}=await req.json()
    if(!validAdminUid(targetUid))return json({error:'UID inválido.'},400)
    // An Auth outage is not evidence that an account is missing.
    const registration=(await lookupRegistrations([targetUid])).get(targetUid)
    if(!registration)return json({error:'Identidade Firebase por verificar.'},503)
    if(action==='delete_orphan'){
      if(auth.adminUser.role!=='owner'||auth.adminUser.uid===targetUid)return json({error:'Operação reservada ao proprietário.'},403)
      if(registration.status!=='missing'||data?.confirmation!==targetUid)return json({error:'O perfil não está confirmado como órfão ou falta confirmação.'},409)
      const db=getAdminFirestore()
      const profile=await db.collection('users').doc(targetUid).get()
      if(!profile.exists)return json({error:'Perfil não encontrado.'},404)
      // Preserve audit evidence. Never merge by name/email or delete automatically.
      const audit=db.collection('adminAuditLogs').doc()
      await audit.create({id:audit.id,adminUid:auth.adminUser.uid,action:'PLAYER_DELETE_ORPHAN',entity:'USER',entityId:targetUid,status:'PENDING',timestamp:new Date().toISOString(),createdAt:FieldValue.serverTimestamp()})
      try{
        await deleteUserCompletely(targetUid,profile.data()?.email)
        await audit.update({status:'SUCCESS'})
        return json({success:true,message:'Perfil órfão eliminado.'})
      }catch(e){await audit.update({status:'FAILED'}).catch(()=>{});throw e}
    }
    if(registration.status==='missing')return json({error:'Perfil órfão: não é possível alterar saldo, XP ou sessão de uma conta inexistente.'},409)
    const result=await mutateAdminPlayer(auth.adminUser,targetUid,action,data)
    return json({success:true,...result})
  }catch(e){return json({error:e instanceof AdminControlError?e.message:'A ação não foi concluída.'},e instanceof AdminControlError?e.status:500)}
}
