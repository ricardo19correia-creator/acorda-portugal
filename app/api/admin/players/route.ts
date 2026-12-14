import { NextResponse } from 'next/server'
import { verifyAdminRequest } from '@/lib/admin-auth'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { lookupRegistrations, isRegistered } from '@/lib/account-registration'
import { isArenaHuman } from '@/lib/arena-ranking-source'
import { FieldPath } from 'firebase-admin/firestore'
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
    const humanEligibility=new Map<string,boolean>()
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
        if(status!=='all'&&p.accountStatus!==status)continue
        humanEligibility.set(d.id,isArenaHuman(d.id,d.data()))
        players.push(p)
        if(players.length===limit){more=true;break}
      }
    }
    // Retain every private profile for moderation/recovery, but distinguish
    // ranking eligibility from the administrative account status.
    const registrations=await lookupRegistrations(players.map(p=>p.uid)).catch(()=>null)
    const deleted:{exists:boolean;id:string}[]=players.length?await db.getAll(...players.map(p=>db.collection('deleted_accounts').doc(p.uid))):[]
    const deletedIds=new Set(deleted.filter(d=>d.exists).map(d=>d.id))
    const withRankingStatus=players.map(p=>{
      if(deletedIds.has(p.uid))return {...p,rankingStatus:'excluded',rankingReason:'Conta eliminada'}
      if(!humanEligibility.get(p.uid))return {...p,rankingStatus:'excluded',rankingReason:'Perfil não elegível'}
      if(!registrations)return {...p,rankingStatus:'unknown',rankingReason:'Verificação temporariamente indisponível'}
      const registration=registrations.get(p.uid)
      if(!isRegistered(registration))return {...p,rankingStatus:'unverified',rankingReason:registration?.status==='disabled'?'Autenticação desativada':'Registo Firebase não confirmado'}
      return {...p,rankingStatus:'eligible',rankingReason:'Perfil e registo confirmados'}
    })
    return json({success:true,players:withRankingStatus,totalCount:players.length,nextCursor:more&&cursor?cursor:null})
  }catch{ return json({error:'Não foi possível consultar os jogadores.'},503) }
}
export async function POST(req:Request){
  const auth=await verifyAdminRequest(req);if(!auth.authorized||!auth.adminUser)return json({error:auth.error},auth.status)
  try{
    const {action,targetUid,data}=await req.json()
    const result=await mutateAdminPlayer(auth.adminUser,targetUid,action,data)
    return json({success:true,...result})
  }catch(e){return json({error:e instanceof AdminControlError?e.message:'A ação não foi concluída.'},e instanceof AdminControlError?e.status:500)}
}
