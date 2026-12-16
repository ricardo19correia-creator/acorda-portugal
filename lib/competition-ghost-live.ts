import { randomBytes } from 'node:crypto'
import type { Firestore, Transaction } from 'firebase-admin/firestore'
import { calculateLevelProgress } from './progression'
import { PRESET_RIVALS, canJoinGhost, ghostOnShift } from './duel-ghost-availability'
import { emptyGhostEconomy, settleGhostGame, type GhostEconomy } from './ghost-economy'
import { REACTION_SHOP_ITEMS } from './shop-catalog'
import { LEAVE_MS, type CompetitionMatch, type CompetitionPlayer } from './competition-core'
import type { GhostProfile } from './duel-ghost-pilot'

const uidAt=(i:number)=>'rival_ia_'+String(i+1).padStart(2,'0')
const collection=(db:Firestore)=>db.collection('competitionAutomaticRivalsV1')
export const liveRivalRef=(db:Firestore,uid:string)=>collection(db).doc(uid)
const shop=REACTION_SHOP_ITEMS
  .filter(i=>i.active&&i.currency==='coins'&&i.unlockType==='purchase'&&!i.consumable&&/^emote_/.test(i.id)&&(i.priceCoins||0)>0)
  .sort((a,b)=>a.priceCoins!-b.priceCoins!)
  .map(i=>({id:i.id,cost:i.priceCoins!}))
type Presence='available'|'offline'|'playing'
type Stored = {state?:GhostProfile['state']; roomId?:string; busyUntil?:number; finishedAt?:number; lastAssignedAt?:number; economy?:GhostEconomy}

export function liveGhostsEnabled(){
  const local=process.env.NODE_ENV==='development'&&process.env.ACORDA_GHOST_LIVE_TEST==='1'&&
    process.env.FIREBASE_PROJECT_ID==='demo-acorda-rivais'&&/^127\.0\.0\.1:[1-9][0-9]{0,4}$/.test(process.env.FIRESTORE_EMULATOR_HOST||'')
  return !!local || (process.env.NODE_ENV==='production'&&process.env.VERCEL_ENV==='production'&&process.env.ACORDA_GHOST_LIVE==='1')
}
function rivalFrom(stored:Stored,slot:number,now:number,busy=false) {
  const preset=PRESET_RIVALS[slot]!,uid=uidAt(slot)
  const state=stored.state??'active'
  const availability:Presence=state!=='retired'&&busy?'playing':
    canJoinGhost({uid,slot,state,finishedAt:stored.finishedAt,roomActive:busy},now)?'available':'offline'
  const economy=stored.economy??emptyGhostEconomy()
  const ghost: GhostProfile = {identity:{uid,displayName:preset.name,district:preset.district,level:calculateLevelProgress(economy.xp).currentLevel.level},state,skill:preset.skill}
  return {ghost,economy,availability,slot,refId:uid,lastAssignedAt:stored.lastAssignedAt??0}
}
async function activeRoom(db:Firestore,stored:Stored,now:number,tx?:Transaction){
  if(!stored.roomId)return false
  const ref=db.collection('competitionMatches').doc(stored.roomId)
  const snap=await(tx?tx.get(ref):ref.get())
  const room=snap.data() as CompetitionMatch|undefined
  return !!room && !['finished','cancelled'].includes(room.state) &&
    room.players.some(p=>!p.uid.startsWith('rival_ia_')&&now-p.heartbeat<=LEAVE_MS)
}
export async function listLiveRivals(db:Firestore,now=Date.now()){
  const refs=PRESET_RIVALS.map((_,i)=>liveRivalRef(db,uidAt(i)))
  const snapshots=await db.getAll(...refs)
  return Promise.all(snapshots.map(async(s,i)=>{
    const stored=(s.data()||{}) as Stored
    return rivalFrom(stored,i,now,await activeRoom(db,stored,now))
  }))
}
export async function reserveLiveRival(db:Firestore,tx:Transaction,now:number,excludeUid:string){
  const eligible=PRESET_RIVALS.map((_,i)=>i).filter(i=>uidAt(i)!==excludeUid&&ghostOnShift(uidAt(i),i,now))
  if(!eligible.length)return null
  const docs=await tx.getAll(...eligible.map(i=>liveRivalRef(db,uidAt(i))))
  const ready=await Promise.all(docs.map(async(d,i)=>{
    const stored=(d.data()||{}) as Stored
    return rivalFrom(stored,eligible[i]!,now,await activeRoom(db,stored,now,tx))
  }))
  const contender=ready
    .filter(r=>r.availability==='available').sort((a,b)=>a.lastAssignedAt-b.lastAssignedAt)[0]
  if(!contender)return null
  const g=contender.ghost
  const opponent:CompetitionPlayer={uid:g.identity.uid,name:g.identity.displayName,district:g.identity.district,
    arena:'arena_terreiro_dourado',rating:1000,answers:[],heartbeat:now}
  return {opponent,ghost:g,seed:randomBytes(32).toString('hex'),ref:liveRivalRef(db,g.identity.uid)}
}
export async function finishLiveRival(db:Firestore,tx:Transaction,m:CompetitionMatch,now:number){
  if(m.kind!=='ai'||m.settled||!['finished','cancelled'].includes(m.state))return
  const bot=m.players.find(p=>/^rival_ia_\d{2}$/.test(p.uid))
  if(!bot){m.settled=true;return}
  const ref=liveRivalRef(db,bot.uid),snapshot=await tx.get(ref)
  const stored=(snapshot.data()||{}) as Stored
  // A stale or cancelled room must not clear a newer reservation.
  if(stored.roomId!==m.id){m.settled=true;return}
  const human=m.players.find(p=>p.uid!==bot.uid)
  const humanAnswers=human?.answers.filter(a=>a.choice>=0).length??0
  const before=stored.economy??emptyGhostEconomy()
  const result=m.state==='finished'&&humanAnswers>=3
    ? settleGhostGame(before,{answered:bot.answers.filter(a=>a.choice>=0).length,correct:bot.answers.filter(a=>a.correct).length,won:m.winner===bot.uid},shop)
    : {economy:before,earnedXp:0,earnedAcordas:0,purchase:null}
  const release={roomId:null,busyUntil:0,finishedAt:now,economy:result.economy}
  tx.set(ref,release,{merge:true})
  if(result.earnedXp>0)tx.create(ref.collection('ledger').doc(m.id),{
    at:now,xp:result.earnedXp,acordas:result.earnedAcordas,
    purchased:result.purchase?.id??null,cost:result.purchase?.cost??0,
  })
  m.settled=true
}
export async function changeLiveRivals(db:Firestore,owner:string,body:Record<string,unknown>){
  const state=body.state
  if(state!=='active'&&state!=='paused'&&state!=='retired')throw new Error('Operação inválida.')
  const ids=PRESET_RIVALS.map((_,i)=>uidAt(i))
  const targets=body.action==='setAll'?ids:body.action==='setState'&&typeof body.uid==='string'&&ids.includes(body.uid)?[body.uid]:[]
  if(!targets.length)throw new Error('Rival não encontrado.')
  const batch=db.batch()
  for(const uid of targets)batch.set(liveRivalRef(db,uid),{state},{merge:true})
  batch.create(db.collection('competitionGhostAudit').doc(),{owner,targets,state,at:Date.now()})
  await batch.commit()
}
