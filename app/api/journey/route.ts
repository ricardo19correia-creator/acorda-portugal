import { LUNA_INVENTORY, LUNA_AID_ID, readCallStock, callStockUpdate } from '@/lib/luna'
import { NextRequest, NextResponse } from 'next/server'
import { FieldValue, type Transaction, type Firestore } from 'firebase-admin/firestore'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { extractUserCoins, extractUserXp, extractUserInventory, getCanonicalBalancePayload } from '@/lib/economy-helpers'
import { calculateLevelProgress } from '@/lib/progression'
import { calculateLevelUpCoinReward } from '@/lib/economy'
import { journeyRef } from '@/lib/journey-server'
import { eligibleRewards, readJourney, journeyProgress, MASTERY_CATEGORIES } from '@/lib/journey'
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
const json = (body: object, status = 200) => NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const aidFields = {
  AID_002: ['fiftyFifty','consumables.help5050','consumables.fiftyFifty','powerUps.help5050','powerUps.fiftyFifty','inventory.aid_50_50','inventory.consumable_50_50','inventory.help5050','inventory.ajuda_5050'],
  AID_003: ['publicVote','consumables.publicVote','consumables.publico','powerUps.publicVote','powerUps.publico','inventory.aid_public_vote','inventory.consumable_public_vote','inventory.publicVote','inventory.ajuda_publico','inventory.HELP_005'],
  AID_004: ['freezeTime','consumables.freezeTime','powerUps.freezeTime','powerUps.freeze','powerUps.congelar','inventory.aid_freeze_time','inventory.consumable_congelar_tempo','inventory.freezeTime','inventory.ajuda_congelar'],
} as const
async function process(request:NextRequest, claimId?:string) {
  try {
    const bearer=request.headers.get('authorization')
    if(!bearer?.startsWith('Bearer ')) return json({error:'Inicia sessão para consultar a Jornada.'},401)
    const token=await verifyPlayerSession(request,bearer.slice(7)).catch(()=>null)
    if(!token?.uid || token.firebase?.sign_in_provider==='anonymous') return json({error:'Sessão inválida.'},401)
    const db:Firestore=getAdminFirestore(), uid=token.uid, userRef=db.collection('users').doc(uid), stateRef=journeyRef(db,uid)
    const result=await db.runTransaction(async (tx:Transaction)=>{
      const [user,snapshot]=await Promise.all([tx.get(userRef),tx.get(stateRef)])
      if(!user.exists) return {status:404,error:'Perfil ainda não disponível.'}
      const data=user.data()||{}, state=readJourney(snapshot.data())
      let xp=extractUserXp(data,0), coins=extractUserCoins(data,0)
      let claimedNow=false
      if(claimId && !state.claimed.includes(claimId)){
        const reward=eligibleRewards(state,xp).find(r=>r.id===claimId)
        if(!reward) return {status:409,error:'Esta recompensa ainda não está desbloqueada.'}
        const updates:Record<string,unknown>={}
        if(reward.call){
          const ref=db.collection(LUNA_INVENTORY).doc(uid), stock=await tx.get(ref), sd=stock.data()||{}
          const quantity=readCallStock(sd,LUNA_AID_ID)+1
          if(quantity>50) return {status:409,error:'Usa algumas chamadas antes de recolheres este prémio.'}
          tx.set(ref,{userId:uid,...callStockUpdate(sd,LUNA_AID_ID,quantity),updatedAt:FieldValue.serverTimestamp()},{merge:true})
          updates['inventory.'+LUNA_AID_ID]=quantity
        }
        if(reward.aid){
          const ref=userRef.collection('aid_inventory').doc(reward.aid)
          const stock=await tx.get(ref)
          const [key,...aliases]=aidFields[reward.aid]
          const inventory=extractUserInventory(data)
          const current=Math.max(0,Number(stock.data()?.quantity)||0,inventory.utilities[key]||0)
          const quantity=current+(reward.quantity||1)
          if(quantity>50) return {status:409,error:'Usa algumas ajudas antes de recolheres este prémio (limite de 50).'}
          for(const field of ['inventory.'+reward.aid,'inventory.utilities.'+key,...aliases]) updates[field]=quantity
          tx.set(ref,{userId:uid,aidId:reward.aid,quantity,updatedAt:FieldValue.serverTimestamp()},{merge:true})
        }
        let gainedCoins=reward.coins||0
        if(reward.xp){
          const oldLevel=calculateLevelProgress(xp).currentLevel.level
          xp+=reward.xp
          const level=calculateLevelProgress(xp).currentLevel.level
          if(level>oldLevel) gainedCoins+=calculateLevelUpCoinReward(oldLevel,level)
          Object.assign(updates,{xp,level,'stats.totalXp':xp})
          tx.set(db.collection('publicProfiles').doc(uid),{uid,xp,level,updatedAt:FieldValue.serverTimestamp()},{merge:true})
          tx.set(userRef.collection('xp_transactions').doc(reward.id),{id:reward.id,userId:uid,amount:reward.xp,sourceType:'journey',sourceId:reward.id,createdAt:FieldValue.serverTimestamp()})
        }
        if(gainedCoins){
          coins+=gainedCoins
          Object.assign(updates,getCanonicalBalancePayload(coins,()=>FieldValue.serverTimestamp()))
          tx.set(userRef.collection('transactions').doc('reward_'+reward.id),{id:'reward_'+reward.id,userId:uid,type:'earn',amount:gainedCoins,reason:reward.label,createdAt:FieldValue.serverTimestamp()})
        }
        if(reward.cosmetic && reward.item){
          updates['inventory.'+reward.cosmetic]=FieldValue.arrayUnion(reward.item)
          updates[reward.cosmetic==='titles'?'ownedTitleIds':reward.cosmetic==='frames'?'unlockedFrames':'unlockedArenas']=FieldValue.arrayUnion(reward.item)
        }
        if(Object.keys(updates).length) tx.update(userRef,{...updates,updatedAt:FieldValue.serverTimestamp()})
        state.claimed.push(reward.id)
        tx.set(stateRef,{...state,updatedAt:FieldValue.serverTimestamp()})
        claimedNow=true
      }
      return {status:200,success:true,xp,coins,progress:journeyProgress(xp),claimed:state.claimed,claimedNow,ready:eligibleRewards(state,xp).map(r=>r.id),categories:Object.fromEntries(MASTERY_CATEGORIES.map(([slug])=>[slug,state.correctIds[slug]?.length||0]))}
    })
    return json(result,result.status)
  } catch(error){console.error('[JOURNEY]',error);return json({error:'Não foi possível sincronizar a Jornada. Tenta novamente.'},503)}
}
export async function GET(request:NextRequest){return process(request)}
export async function POST(request:NextRequest){
  const body=await request.json().catch(()=>({}))
  if(typeof body.claimId!=='string'||!body.claimId||body.claimId.length>100) return json({error:'Recompensa inválida.'},400)
  return process(request,body.claimId)
}
