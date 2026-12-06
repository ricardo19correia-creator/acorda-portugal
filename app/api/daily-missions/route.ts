import { verifyPlayerSession } from '@/lib/exclusive-session'
import { NextRequest, NextResponse } from 'next/server'
import { FieldValue, Timestamp, type Firestore, type Transaction, type DocumentData } from 'firebase-admin/firestore'
import { getAdminAuth, getAdminFirestore } from '@/lib/firebase-admin'
import {
  lisbonDay, selectDailyMissions, missionById, missionProgress, missionMatch, countSelectedAnswers,
  LEGACY_MISSION_IDS, type MissionMatch, type DailyMissionDefinition,
} from '@/lib/daily-missions-core'
import { longestCorrectStreak } from '@/lib/achievement-progress'
import { extractUserXp, extractUserCoins, getCanonicalBalancePayload } from '@/lib/economy-helpers'
import { calculateLevelProgress } from '@/lib/progression'
import { calculateLevelUpCoinReward } from '@/lib/economy'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
const json = (body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const validId=(id:unknown):id is string=>typeof id==='string' && id.length>0 && id.length<=300 && !id.includes('/')
const safeNumber=(v:unknown)=>typeof v==='number' && Number.isFinite(v) && v>=0
const isHuman=(p:any)=>p?.uid && p.isNpc!==true && p.isBot!==true && (!p.playerType||p.playerType==='human') && !/^(bot_|npc_|guest_)/i.test(p.uid)

// Recover receipts from the older app and resilient offline fallback. A profile
// counter alone never qualifies; each reward must match its actual stored game.
async function reconcileLegacy(tx:Transaction,db:Firestore,uid:string,rewards:FirebaseFirestore.QueryDocumentSnapshot[],known:Set<string>):Promise<MissionMatch[]> {
  const pending=rewards.filter(r=>!known.has(r.id) && r.data().userId===uid && (r.data().matchId===r.id||r.data().matchId===undefined))
  if(!pending.length)return []
  const lookups=pending.map(r=>{
    const d=r.data()
    if(d.gameType==='1v1'||d.matchType==='duel_1v1')return [db.collection('duels').doc(r.id)]
    const game=db.collection('games').doc(r.id)
    return d.gameType==='event'&&validId(d.eventId)?[db.collection('events').doc(d.eventId).collection('matches').doc(r.id),game]:[game]
  })
  const existingReceiptRefs=pending.map(r=>db.collection('dailyMissionProgress').doc(uid).collection('receipts').doc(r.id))
  const flat=[...lookups.flat(),...existingReceiptRefs]
  const snapshots=await tx.getAll(...flat)
  const byPath=new Map(snapshots.map(s=>[s.ref.path,s]))
  const matches:MissionMatch[]=[]
  for(let i=0;i<pending.length;i++){
    const r=pending[i],d=r.data(), refs=lookups[i]
    if(byPath.get(existingReceiptRefs[i].path)?.exists)continue
    const g=refs.map(ref=>byPath.get(ref.path)).find(s=>s?.exists)?.data()
    if(!g)continue
    if(d.gameType==='1v1'||d.matchType==='duel_1v1'){
      const a=g.playerA,b=g.playerB
      if(g.status!=='finished'||!isHuman(a)||!isHuman(b)||a.uid===b.uid)continue
      const player=a.uid===uid?a:b.uid===uid?b:null
      if(!player||!Array.isArray(player.answers))continue
      const answers=player.answers
      const answered=countSelectedAnswers(answers)
      const correct=answers.filter((x:any)=>x?.isCorrect===true && ['A','B','C','D'].includes(x.selectedOption)).length
      matches.push(missionMatch(r.id,'1v1',null,answered,correct,longestCorrectStreak(answers),answered>0))
    }else{
      // The completed match and the reward need to agree on account/result.
      if(g.userId!==uid || !safeNumber(g.totalQuestions)||!safeNumber(g.correctAnswers)
        || g.totalQuestions!==d.totalQuestions || g.correctAnswers!==d.correctAnswers
        || !(g.processed===true || g.status==='completed' || g.createdAt))continue
      const answered=safeNumber(d.questionsAnswered)?Math.min(d.questionsAnswered,d.totalQuestions):d.totalQuestions
      matches.push(missionMatch(r.id,d.gameType,g.category||d.categorySlug,answered,d.correctAnswers,d.bestStreak??g.bestStreak,true))
    }
  }
  return matches
}

async function processBoard(request:NextRequest,claim?:{date:string;missionId:string}){
  const day=lisbonDay()
  try {
    const header=request.headers.get('authorization')
    if(!header?.startsWith('Bearer ')){
      if(claim)return json({error:'Inicia sessão para reclamar recompensas.'},401)
      return json({success:true,guest:true,...day,missions:missionProgress(selectDailyMissions('guest',day.date),[],{})})
    }
    const token=await verifyPlayerSession(request, header.slice(7)).catch(()=>null)
    if(!token?.uid || token.firebase?.sign_in_provider==='anonymous')return json({error:'Sessão inválida. Inicia sessão novamente.'},401)
    if(claim&&claim.date!==day.date)return json({error:'As missões renovaram. Consulta o novo ciclo.'},409)
    const uid=token.uid
    const db:Firestore=getAdminFirestore()
    const userRef=db.collection('users').doc(uid),publicRef=db.collection('publicProfiles').doc(uid)
    const root=db.collection('dailyMissionProgress').doc(uid)
    const boardRef=root.collection('days').doc(day.date)
    const result=await db.runTransaction(async tx=>{
      const auditRefs=LEGACY_MISSION_IDS.map(id=>userRef.collection('xp_transactions').doc(`mission_${day.date}_${id}`))
      const [user,board,receipts,rewards,publicProfile,...oldAudits]=await Promise.all([
        tx.get(userRef),tx.get(boardRef),
        tx.get(root.collection('receipts').where('date','==',day.date)),
        tx.get(userRef.collection('match_rewards').where('processedAt','>=',Timestamp.fromMillis(day.startsAt)).where('processedAt','<',Timestamp.fromMillis(day.resetsAt))),
        tx.get(publicRef),...auditRefs.map(ref=>tx.get(ref)),
      ] as const)
      if(!user.exists)return {error:'Perfil ainda não disponível.',status:404}
      const u=user.data()||{},existing=board.data()||{}
      const legacy=u.dailyMissions?.date===day.date?u.dailyMissions.claimed||{}:{}
      const oldClaims:Record<string,boolean>={}
      LEGACY_MISSION_IDS.forEach((id,index)=>{if(legacy[id]===true||oldAudits[index]?.exists)oldClaims[id]=true})
      // Preserve an already-started paid legacy cycle; otherwise assign the new
      // randomized board immediately. All subsequent requests use stored IDs.
      const savedIds=Array.isArray(existing.missionIds)?existing.missionIds.filter((id:unknown)=>typeof id==='string'&&missionById(id)):null
      const definitions:DailyMissionDefinition[]=savedIds?.length===3
        ?savedIds.map((id:string)=>missionById(id)!)
        :Object.keys(oldClaims).length>0?LEGACY_MISSION_IDS.map(id=>missionById(id)!):selectDailyMissions(uid,day.date)
      const claims:Record<string,boolean>={...oldClaims,...(existing.claimed||{})}
      const confirmed:MissionMatch[]=receipts.docs.map(doc=>doc.data() as MissionMatch)
      const actual=await reconcileLegacy(tx,db,uid,rewards.docs,new Set(confirmed.map(m=>m.id)))
      const matches=[...confirmed,...actual]
      let missions=missionProgress(definitions,matches,claims)
      let xp=extractUserXp(u,0),coins=extractUserCoins(u,0)
      let alreadyClaimed=false,xpEarned=0,coinsEarned=0
      if(claim){
        const m=missions.find(x=>x.id===claim.missionId)
        if(!m)return {error:'Esta missão não faz parte do teu ciclo de hoje.',status:409}
        if(m.isClaimed)alreadyClaimed=true
        else if(!m.isComplete)return {error:`Objetivo incompleto: ${m.progress}/${m.target}.`,status:409}
        else {
          xpEarned=m.xpReward
          const oldLevel=calculateLevelProgress(xp).currentLevel.level
          xp+=xpEarned
          const level=calculateLevelProgress(xp).currentLevel.level
          coinsEarned=m.coinsReward+(level>oldLevel?calculateLevelUpCoinReward(oldLevel,level):0)
          coins+=coinsEarned
          const balanceUpdate:FirebaseFirestore.UpdateData<DocumentData>={xp,level,'stats.totalXp':xp,...getCanonicalBalancePayload(coins,()=>FieldValue.serverTimestamp())}
          // Keep the paid flag visible to an older app still open during rollout.
          if(u.dailyMissions?.date===day.date)balanceUpdate['dailyMissions.claimed.'+m.id]=true
          tx.update(userRef,balanceUpdate)
          const pub=publicProfile.data()||{}
          tx.set(publicRef,{uid,displayName:u.displayName||pub.displayName||'Jogador',district:u.district||pub.district||'Portugal',xp,level,updatedAt:FieldValue.serverTimestamp()},{merge:true})
          const key=`mission_${day.date}_${m.id}`
          tx.set(userRef.collection('xp_transactions').doc(key),{id:key,userId:uid,missionId:m.id,missionTitle:m.title,date:day.date,amount:xpEarned,coinsAwarded:coinsEarned,sourceType:'daily_mission',sourceId:m.id,claimedAt:FieldValue.serverTimestamp()})
          tx.set(userRef.collection('transactions').doc(key),{id:key,userId:uid,type:'earn',amount:coinsEarned,reason:'Missão diária: '+m.title,missionId:m.id,date:day.date,createdAt:FieldValue.serverTimestamp()})
          claims[m.id]=true
          missions=missionProgress(definitions,matches,claims)
        }
      }
      const missionIds=definitions.map(m=>m.id)
      // Persist per-player, per-day immutable assignment and claim receipts.
      if(!board.exists||xpEarned>0||Object.keys(oldClaims).some(id=>existing.claimed?.[id]!==true)){
        tx.set(boardRef,{uid,date:day.date,missionIds,claimed:claims,updatedAt:FieldValue.serverTimestamp()},{merge:true})
      }
      // Persist verified legacy match receipts once, avoiding repeat historical
      // reads on every refresh. Never count them again alongside canonical ones.
      for(const m of actual)tx.set(root.collection('receipts').doc(m.id),{...m,uid,date:day.date,recordedAt:FieldValue.serverTimestamp()},{merge:true})
      return {success:true,...day,serverNow:Date.now(),missions,xp,coins,alreadyClaimed,xpEarned,coinsEarned,status:200}
    })
    if('error' in result)return json({error:result.error},result.status)
    return json(result)
  }catch(error){
    console.error('[DAILY_MISSIONS]',error)
    return json({error:'Não foi possível confirmar as missões. Tenta novamente.'},503)
  }
}
export async function GET(request:NextRequest){return processBoard(request)}
export async function POST(request:NextRequest){
  const body=await request.json().catch(()=>null)
  if(!body||typeof body.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(body.date)||typeof body.missionId!=='string'||!missionById(body.missionId))return json({error:'Missão inválida.'},400)
  return processBoard(request,{date:body.date,missionId:body.missionId})
}
