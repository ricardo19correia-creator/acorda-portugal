'use client'
import { auth } from '@/lib/firebase'
import { getVerifiedSessionId } from '@/lib/session-manager'
import { filterActiveRealPlayers, HEARTBEAT_INTERVAL_MS, OFFLINE_TTL_MS, PRESENCE_POLL_MS, PRESENCE_SESSION_ENDED, type RealCommunityState, type RealUserActivity } from '@/lib/presence-core'
export { filterActiveRealPlayers, sanitizePublicDisplayName, extractDocTimestamp, HEARTBEAT_INTERVAL_MS, OFFLINE_TTL_MS } from '@/lib/presence-core'
export type { RealPlayerPresence, RealCommunityState, RealUserActivity } from '@/lib/presence-core'
export interface HeartbeatMeta {
  activity?: RealUserActivity
  currentPage?: string
  currentGameId?: string|null
}
let lastSequence=0
function nextSequence(){
  try{const previous=Number(sessionStorage.getItem('ap_presence_sequence')||0);lastSequence=Math.max(Date.now(),lastSequence+1,previous+1);sessionStorage.setItem('ap_presence_sequence',String(lastSequence))}
  catch{lastSequence=Math.max(Date.now(),lastSequence+1)}
  return lastSequence
}
function getSource(){
  try{
    let id=sessionStorage.getItem('ap_verified_presence_source')
    if(!id){id=crypto.randomUUID?.()||`tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;sessionStorage.setItem('ap_verified_presence_source',id)}
    return id
  }catch{return 'tab-fallback'}
}
function deleted(uid:string){
  try{return localStorage.getItem('account_deleted')==='true'||sessionStorage.getItem('account_deleted')==='true'||localStorage.getItem('account_deleted_'+uid)==='true'}catch{return false}
}
async function publish(uid:string,action:'heartbeat'|'offline',meta:HeartbeatMeta={}){
  const lease=getVerifiedSessionId(uid),user=auth.currentUser
  if(!lease||!user||user.uid!==uid||user.isAnonymous||deleted(uid))return
  const seq=nextSequence(),source=getSource()
  try{
    const token=await user.getIdToken()
    if(getVerifiedSessionId(uid)!==lease||auth.currentUser?.uid!==uid)return
    if(action==='heartbeat'&&document.visibilityState==='hidden')return
    const response=await fetch('/api/presence',{method:'POST',credentials:'same-origin',cache:'no-store',keepalive:action==='offline',signal:AbortSignal.timeout(7000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,...meta,source,seq})})
    if(response.ok)void presenceManager.refresh()
  }catch{/* Network loss: server expiry is absolute and bounded. */}
}
export async function sendRealHeartbeat(user:{uid:string;displayName?:string|null;photoURL?:string|null}|null,_profile?:unknown,activityOrMeta:RealUserActivity|HeartbeatMeta='browsing',_coords?:unknown,_accuracy?:unknown,_source?:unknown){
  if(!user?.uid)return
  return publish(user.uid,'heartbeat',typeof activityOrMeta==='string'?{activity:activityOrMeta}:activityOrMeta)
}
export async function markRealOffline(uid:string|null|undefined,_force=false){
  if(uid)return publish(uid,'offline')
}
export async function stopPresenceCompletely(uid:string){
  if(!uid)return
  // Hide immediately locally; the account deletion API also removes private presence.
  presenceManager.suppress(uid,getVerifiedSessionId(uid))
  await markRealOffline(uid)
  try{localStorage.setItem('account_deleted','true');sessionStorage.setItem('account_deleted','true');localStorage.setItem('account_deleted_'+uid,'true')}catch{}
}

class PresenceSubscriptionManager {
  private subscribers=new Set<(state:RealCommunityState)=>void>()
  private rawDocs:any[]=[]
  private timer:ReturnType<typeof setInterval>|null=null
  private ticker:ReturnType<typeof setInterval>|null=null
  private controller:AbortController|null=null
  private currentUid:string|undefined
  private loading=true
  private unavailable=false
  private serverTime=0
  private receivedAt=0
  private suppressed=new Map<string,number>()
  private generation=0
  private idleTimer:ReturnType<typeof setTimeout>|null=null

  private now(){return this.serverTime?this.serverTime+Math.max(0,performance.now()-this.receivedAt):Date.now()}
  public getState():RealCommunityState{
    const now=this.now()
    for(const [key,until] of this.suppressed)if(until<=now)this.suppressed.delete(key)
    const docs=this.rawDocs.filter(d=>!this.suppressed.has(d.userId+':'+d.sessionId))
    return {...filterActiveRealPlayers(docs,this.currentUid,now),loading:this.loading,unavailable:this.unavailable}
  }
  public subscribe(cb:(state:RealCommunityState)=>void,uid?:string){
    if(this.idleTimer!==null){clearTimeout(this.idleTimer);this.idleTimer=null}
    this.currentUid=uid;this.subscribers.add(cb);cb(this.getState())
    if(this.subscribers.size===1)this.start()
    return ()=>{
      this.subscribers.delete(cb)
      // A route change may briefly unmount all consumers. Never discard a verified
      // snapshot or abort an in-flight poll merely because a header is remounting.
      if(this.subscribers.size===0&&this.idleTimer===null){
        this.idleTimer=setTimeout(()=>{this.idleTimer=null;if(!this.subscribers.size)this.stopListening()},3000)
      }
    }
  }
  public updateCurrentUid(uid?:string){this.currentUid=uid;this.notify()}
  public suppress(uid:string,lease:string|null){
    if(lease){this.suppressed.set(uid+':'+lease,this.now()+OFFLINE_TTL_MS+10_000);this.rawDocs=this.rawDocs.filter(d=>d.userId!==uid||d.sessionId!==lease)}
    this.notify()
  }
  private sessionEnded=(e:Event)=>{
    const detail=(e as CustomEvent<{uid:string;id:string}>).detail
    if(detail?.uid&&detail.id)this.suppress(detail.uid,detail.id)
  }
  private visible=()=>{if(document.visibilityState==='visible')void this.refresh()}
  private start(){
    if(typeof window==='undefined'||this.timer)return
    window.addEventListener(PRESENCE_SESSION_ENDED,this.sessionEnded)
    window.addEventListener('focus',this.visible)
    window.addEventListener('online',this.visible)
    document.addEventListener('visibilitychange',this.visible)
    void this.refresh()
    this.timer=setInterval(()=>{if(document.visibilityState==='visible')void this.refresh()},PRESENCE_POLL_MS)
    // Local expiry continues even if the server doesn't send another document.
    this.ticker=setInterval(()=>this.notify(),1000)
  }
  public async refresh(){
    if(typeof window==='undefined'||!this.subscribers.size||this.controller)return
    const epoch=this.generation,controller=new AbortController()
    this.controller=controller
    const timeout=setTimeout(()=>controller.abort(),7000)
    try{
      const response=await fetch('/api/presence',{cache:'no-store',credentials:'same-origin',signal:controller.signal})
      if(!response.ok)throw Error('presence unavailable')
      const data=await response.json()
      if(!Number.isFinite(data.serverNow)||!Array.isArray(data.players))throw Error('invalid presence response')
      if(epoch!==this.generation)return
      this.serverTime=data.serverNow;this.receivedAt=performance.now();this.rawDocs=data.players;this.unavailable=false
    }catch{
      if(epoch!==this.generation)return
      // Never display stale cached names/counts when verification is unavailable.
      this.rawDocs=[];this.unavailable=true
    }finally{
      clearTimeout(timeout)
      if(this.controller===controller)this.controller=null
      if(epoch===this.generation){this.loading=false;this.notify()}
    }
  }
  private stopListening(){
    if(this.idleTimer!==null){clearTimeout(this.idleTimer);this.idleTimer=null}
    this.generation++;this.controller?.abort();this.controller=null
    if(this.timer)clearInterval(this.timer);if(this.ticker)clearInterval(this.ticker)
    this.timer=null;this.ticker=null;this.rawDocs=[];this.loading=true;this.unavailable=false
    if(typeof window!=='undefined'){
      window.removeEventListener(PRESENCE_SESSION_ENDED,this.sessionEnded);window.removeEventListener('focus',this.visible);window.removeEventListener('online',this.visible);document.removeEventListener('visibilitychange',this.visible)
    }
  }
  public stop(){this.stopListening();this.notify()}
  private notify(){const state=this.getState();this.subscribers.forEach(cb=>{try{cb(state)}catch{}})}
}
export const presenceManager=new PresenceSubscriptionManager()
