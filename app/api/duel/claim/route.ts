import { NextResponse } from 'next/server'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { extractUserCoins,extractUserXp } from '@/lib/economy-helpers'
import { calculateLevelProgress } from '@/lib/progression'

export const dynamic='force-dynamic'
/** Legacy rooms are a non-classified mode. They are client-writable, so they cannot grant XP, coins, or rating.
 * Existing recorded rewards remain intact. Official duels settle automatically through /api/competition. */
export async function POST(request:Request){
  try{
    const identity=await verifyPlayerSession(request)
    if(!identity)return NextResponse.json({error:'Inicia sessão.'},{status:401})
    const {duelId}=await request.json()
    if(typeof duelId!=='string'||!duelId||duelId.includes('/')||duelId.length>200)return NextResponse.json({error:'Duelo inválido.'},{status:400})
    const db=getAdminFirestore(),uid=identity.uid
    const [duel,user,reward]=await Promise.all([db.collection('duels').doc(duelId).get(),db.collection('users').doc(uid).get(),db.collection('users').doc(uid).collection('match_rewards').doc(duelId).get()])
    const d=duel.data()
    if(!user.exists||!d||![d.playerA?.uid,d.playerB?.uid].includes(uid))return NextResponse.json({error:'Duelo indisponível.'},{status:403})
    const data=user.data(),xp=extractUserXp(data),coins=extractUserCoins(data),level=calculateLevelProgress(xp).currentLevel
    const awarded=reward.data(),winner=d.winnerUid,draw=winner===null
    return NextResponse.json({success:true,casual:true,xp:awarded?.xpEarned||0,coins:awarded?.coinsEarned||0,oldXp:xp,newXp:xp,oldCoins:coins,newCoins:coins,oldLevel:level.level,newLevel:level.level,leveledUp:false,levelTitle:level.title,isWinner:winner===uid,isDraw:draw,isLoser:!draw&&winner!==uid,alreadyClaimed:true})
  }catch{return NextResponse.json({error:'Não foi possível consultar a partida livre.'},{status:400})}
}
