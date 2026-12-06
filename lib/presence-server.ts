import { getAdminFirestore } from '@/lib/firebase-admin'
import { SESSION_COLLECTION, ownsSession, type SessionRecord } from '@/lib/exclusive-session'
import { VERIFIED_PRESENCE_COLLECTION, OFFLINE_TTL_MS, sanitizePublicDisplayName, filterActiveRealPlayers } from '@/lib/presence-core'
import type { VerifiedPlayerIdentity } from '@/lib/personal-avatar-auth'

export async function writeVerifiedPresence(identity:VerifiedPlayerIdentity,secret:string,body:any){
  const db=getAdminFirestore(),uid=identity.uid
  const sessionRef=db.collection(SESSION_COLLECTION).doc(uid)
  const ref=db.collection(VERIFIED_PRESENCE_COLLECTION).doc(uid)
  const userRef=db.collection('users').doc(uid)
  return db.runTransaction(async(tx:any)=>{
    const [lease,profile,previous,deleted]=await Promise.all([tx.get(sessionRef),tx.get(userRef),tx.get(ref),tx.get(db.collection('deleted_accounts').doc(uid))])
    const session=lease.data() as SessionRecord|undefined
    if(identity.anonymous||!ownsSession(session,secret)||!profile.exists||deleted.exists)return false
    const old=previous.data()
    const source=typeof body.source==='string'&&/^[\w-]{1,100}$/.test(body.source)?body.source:''
    const seq=Number.isSafeInteger(body.seq)&&body.seq>=0?body.seq:0
    if(!source||seq<=0)return false
    if(old?.sessionId===session!.sessionId&&old.source===source&&Number(old.seq)>=seq)return true
    const now=Date.now()
    const offline=body.action==='offline'
    const p=profile.data()||{}
    const district=typeof p.district==='string'?p.district.trim().slice(0,50)||'Portugal':'Portugal'
    const activity=body.activity==='duel'?'duel':body.activity==='playing'?'playing':'browsing'
    const gameId=typeof body.currentGameId==='string'&&/^[\w.:-]{1,150}$/.test(body.currentGameId)?body.currentGameId:null
    const pic=[p.photoURL,p.avatar,p.avatarUrl].find(v=>typeof v==='string'&&v.length<=2048)||null
    // Canonical identity only: never accept a public name, avatar, UID or lease from the client.
    tx.set(ref,{userId:uid,sessionId:session!.sessionId,source,seq,
      displayName:sanitizePublicDisplayName(p.displayName||identity.name,district),district,photoURL:pic,
      equippedFrame:typeof p.equippedFrame==='string'?p.equippedFrame:typeof p.equipped?.frameId==='string'?p.equipped.frameId:'default',
      level:typeof p.level==='number'?p.level:1,
      activity:offline?'browsing':activity,currentGameId:offline?null:gameId,
      lastSeen:now,expiresAt:offline?now:now+OFFLINE_TTL_MS,online:!offline,isOnline:!offline
    })
    return true
  })
}
export async function readVerifiedPresence(){
  const db=getAdminFirestore()
  const now=Date.now()
  const snapshot=await db.collection(VERIFIED_PRESENCE_COLLECTION).where('expiresAt','>',now).get()
  const serverNow=Date.now()
  const data=snapshot.docs.map((d:any)=>d.data()).filter((d:any)=>d?.sessionId&&d?.userId)
  const state=filterActiveRealPlayers(data,undefined,serverNow)
  // Expose public identity only. Session marker is opaque, not a credential;
  // no cookie, token, source, device ID, internal timestamps, or private profile is returned.
  return {serverNow,...state,players:state.players.map(({currentGameId,currentDeviceId,currentPage,currentSessionId,updatedAt,...p})=>p)}
}
