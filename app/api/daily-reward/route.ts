import type { Firestore, Transaction } from 'firebase-admin/firestore'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminAuth, getAdminFirestore } from '@/lib/firebase-admin'
import { FieldValue } from 'firebase-admin/firestore'
import { evaluateDailyRewardStatus, DAILY_REWARDS_SCHEDULE, getTodayDateString } from '@/lib/daily-reward-core'
import { extractUserCoins, getCanonicalBalancePayload } from '@/lib/economy-helpers'
import { xpProgress } from '@/lib/xp-integrity'

export const dynamic = 'force-dynamic'
export async function POST(request: NextRequest) {
  try {
    const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1]
    const user = token ? await verifyPlayerSession(request, token).catch(()=>null) : null
    if (!user?.uid) return NextResponse.json({error:'Sessão inválida.'},{status:401})
    const uid = user.uid
    const db: Firestore = getAdminFirestore()
    const userRef = db.collection('users').doc(uid)
    const result = await db.runTransaction(async (tx: Transaction) => {
      const snap = await tx.get(userRef)
      if (!snap.exists) throw new Error('Perfil indisponível.')
      const data = snap.data() || {}
      const today = getTodayDateString()
      const receiptRef = userRef.collection('xp_transactions').doc('daily_reward_'+today)
      const receipt = await tx.get(receiptRef)
      const status = evaluateDailyRewardStatus(data)
      if (receipt.exists || !status.canClaim) return {success:false,alreadyClaimed:true,currentDay:status.currentDay}
      const reward = DAILY_REWARDS_SCHEDULE.find(r=>r.day===status.currentDay) || DAILY_REWARDS_SCHEDULE[0]
      const progress = xpProgress(data,reward.xp || 0)
      const coins = extractUserCoins(data) + (reward.coins || 0)
      const dailyReward = {lastClaimedDate:today,currentDay:reward.day}
      const patch:Record<string,any> = {...progress,'stats.totalXp':progress.xp,...getCanonicalBalancePayload(coins,()=>FieldValue.serverTimestamp()),dailyReward}
      if (reward.powerUp) patch['consumables.'+reward.powerUp] = FieldValue.increment(1)
      tx.update(userRef,patch)
      tx.set(db.collection('publicProfiles').doc(uid),{uid, ...progress,updatedAt:FieldValue.serverTimestamp()},{merge:true})
      tx.set(receiptRef,{userId:uid,amount:reward.xp||0,sourceType:'daily_reward',sourceId:today,createdAt:FieldValue.serverTimestamp()})
      return {success:true,reward,currentDay:reward.day,newTotalXp:progress.xp,newLevel:progress.level,newTotalCoins:coins,dailyReward}
    })
    return NextResponse.json(result)
  } catch(err) {
    console.error('[DAILY_REWARD]',err)
    return NextResponse.json({error:'Não foi possível guardar a recompensa.'},{status:500})
  }
}
