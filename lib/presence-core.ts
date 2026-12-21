import { isSyntheticPlayer } from '@/lib/synthetic-player'

/** Shared protocol. The active-presence collection is server-owned (Admin SDK only). */
export const VERIFIED_PRESENCE_COLLECTION = 'verifiedPlayerPresence'
export const HEARTBEAT_INTERVAL_MS = 20_000
export const OFFLINE_TTL_MS = 45_000
export const PRESENCE_POLL_MS = 5_000
export const PRESENCE_SESSION_ENDED = 'ap_verified_presence_session_ended'
export type RealUserActivity = 'playing' | 'duel' | 'browsing'
export interface RealPlayerPresence {
  userId: string
  sessionId?: string
  currentSessionId?: string
  currentDeviceId?: string
  currentPage?: string
  currentGameId?: string | null
  displayName: string
  photoURL?: string | null
  avatar?: string | null
  district: string
  city?: string
  activity: RealUserActivity
  lastSeen: number
  expiresAt?: number
  online: boolean
  isOnline?: boolean
  level?: number
  xp?: number
  title?: string
  equippedFrame?: string
  updatedAt?: unknown
}
export interface RealCommunityState {
  humanOnline: number
  playingCount: number
  duelCount: number
  players: RealPlayerPresence[]
  loading?: boolean
  unavailable?: boolean
}
export function sanitizePublicDisplayName(name?: string | null, district?: string): string {
  const clean=typeof name==='string'?name.trim():''
  if(!clean)return district?`Cidadão (${district})`:'Jogador Nacional'
  return clean.includes('@')?(clean.split('@')[0].slice(0,20)||'Jogador'):clean.slice(0,24)
}
export function extractDocTimestamp(d:any):number {
  if(typeof d?.updatedAt?.toMillis==='function')return d.updatedAt.toMillis()
  if(typeof d?.updatedAt?.seconds==='number')return d.updatedAt.seconds*1000+Math.floor((d.updatedAt.nanoseconds||0)/1e6)
  return typeof d?.lastSeen==='number'?d.lastSeen:0
}
/** Never derive "now" from the latest stored document: time MUST keep advancing. */
export function filterActiveRealPlayers(rawDocs:any[],currentUid?:string,now=Date.now()):RealCommunityState{
  const active=new Map<string,RealPlayerPresence>()
  for(const d of rawDocs||[]){
    if(!d||typeof d.userId!=='string'||!d.userId||isSyntheticPlayer(d.userId,d)||d.online!==true||d.isOnline!==true)continue
    const seen=extractDocTimestamp(d)
    if(!Number.isFinite(seen)||seen<=0||seen>now+5_000)continue
    const expiry=Math.min(seen+OFFLINE_TTL_MS,typeof d.expiresAt==='number'?d.expiresAt:0)
    if(!Number.isFinite(expiry)||now>=expiry)continue
    const activity:RealUserActivity=d.activity==='playing'||d.activity==='duel'?d.activity:'browsing'
    const avatar=typeof d.photoURL==='string'?d.photoURL:typeof d.avatar==='string'?d.avatar:null
    const district=typeof d.district==='string'?d.district.trim()||'Portugal':'Portugal'
    const player:RealPlayerPresence={userId:d.userId,sessionId:d.sessionId,currentSessionId:d.currentSessionId,currentDeviceId:d.currentDeviceId,currentPage:d.currentPage,currentGameId:d.currentGameId||null,displayName:sanitizePublicDisplayName(d.displayName,district),photoURL:avatar,avatar,district,activity,lastSeen:seen,expiresAt:expiry,online:true,isOnline:true,level:typeof d.level==='number'?d.level:1,xp:typeof d.xp==='number'?d.xp:undefined,title:typeof d.title==='string'?d.title:'Patriota',equippedFrame:typeof d.equippedFrame==='string'?d.equippedFrame:undefined}
    const old=active.get(player.userId)
    if(!old||old.lastSeen<seen)active.set(player.userId,player)
  }
  const players=Array.from(active.values()).sort((a,b)=>a.userId===currentUid?-1:b.userId===currentUid?1:b.lastSeen-a.lastSeen)
  return {humanOnline:players.length,playingCount:players.filter(p=>p.activity==='playing').length,duelCount:players.filter(p=>p.activity==='duel').length,players,loading:false}
}
