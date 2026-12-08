import { NextResponse } from 'next/server'
import { verifyAdminRequest } from '@/lib/admin-auth'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { QuestionRegistry } from '@/lib/question-system/registry'
import { filterActiveRealPlayers, VERIFIED_PRESENCE_COLLECTION } from '@/lib/presence-core'
import { adminGame, adminTransaction, adminDate } from '@/lib/admin-player-control'
import { COROA_EVENT_ID } from '@/lib/events-service'

export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store, max-age=0'}
const safeText=(v:unknown,n=200)=>typeof v==='string'?v.slice(0,n):''
export async function GET(req:Request){
  const auth=await verifyAdminRequest(req)
  if(!auth.authorized)return NextResponse.json({error:auth.error},{status:auth.status,headers})
  try{
    const db=getAdminFirestore(),now=Date.now(),ev=db.collection('events').doc(COROA_EVENT_ID)
    const [users,duels,games,online,queue,alerts,settings,history,transactions,participants,feedback,reports,missionUsers,purchases,audit]=await Promise.all([
      db.collection('users').count().get(),
      db.collection('duels').where('status','in',['waiting','matched','playing']).count().get(),
      db.collection('games').where('processed','==',true).count().get(),
      db.collection(VERIFIED_PRESENCE_COLLECTION).where('expiresAt','>',now).get(),
      db.collection('duelQueue').count().get(),
      db.collection('adminAlerts').orderBy('timestamp','desc').limit(20).get(),
      db.collection('adminSettings').doc('global').get(),
      db.collection('games').orderBy('processedAt','desc').limit(100).get(),
      db.collection('coin_transactions').orderBy('createdAt','desc').limit(20).get(),
      ev.collection('participants').count().get(),
      db.collection('feedback').count().get(),
      db.collection('community_reports').count().get(),
      db.collection('dailyMissionProgress').count().get(),
      db.collection('googlePlayPurchases').count().get(),
      db.collection('adminAuditLogs').orderBy('timestamp','desc').limit(10).get(),
    ])
    const presence=filterActiveRealPlayers(online.docs.map((d:any)=>d.data()),undefined,Date.now())
    const recentGames=history.docs.filter((d:any)=>d.data()?.processed===true).map((d:any)=>adminGame(d.id,d.data()))
    const totals=recentGames.reduce((a:any,g:any)=>({correct:a.correct+g.correctAnswers,questions:a.questions+g.totalQuestions}),{correct:0,questions:0})
    const categories:Record<string,number>={},districts:Record<string,number>={}
    for(const g of recentGames)if(g.category)categories[g.category]=(categories[g.category]||0)+1
    for(const p of presence.players)districts[p.district]=(districts[p.district]||0)+1
    const registry=QuestionRegistry.getInstance(),stats=registry.getSystemStats(),all=registry.getAllQuestions()
    const recentAlerts=alerts.docs.map((d:any)=>{const a=d.data();return {id:d.id,title:safeText(a.title||a.type||'Alerta'),message:safeText(a.message||a.description,500),severity:safeText(a.severity||a.level),timestamp:adminDate(a.timestamp)}})
    const recentAudit=audit.docs.map((d:any)=>({id:d.id,action:safeText(d.data().action),entity:safeText(d.data().entity),entityId:safeText(d.data().entityId),timestamp:adminDate(d.data().timestamp),status:safeText(d.data().status)}))
    return NextResponse.json({success:true,data:{updatedAt:Date.now(),kpis:{
      totalUsers:users.data().count,activeMatchesCount:duels.data().count,completedMatchesCount:games.data().count,totalQuestions:all.length,publishedQuestions:all.length,
      categoriesCount:stats.totalThemes,subcategoriesCount:stats.totalSubthemes,alertsCount:recentAlerts.length,online:presence.humanOnline,playing:presence.playingCount,duelling:presence.duelCount,queue:queue.data().count,
      eventParticipants:participants.data().count,feedback:feedback.data().count,reports:reports.data().count,missionUsers:missionUsers.data().count,purchases:purchases.data().count,chaosQuestions:registry.getTemaCompleto('modo-maluco').length,
    },settings:settings.data()||{},recentAlerts,recentAudit,recentGames,recentTransactions:transactions.docs.map((d:any)=>adminTransaction(d.id,d.data())),players:presence.players.map(p=>({uid:p.userId,name:p.displayName,district:p.district,activity:p.activity,lastSeen:p.lastSeen,gameId:p.currentGameId})),
      stats:{sampleGames:recentGames.length,accuracy:totals.questions?Math.round(totals.correct/totals.questions*1000)/10:null,categories:Object.entries(categories).sort((a,b)=>b[1]-a[1]),districts:Object.entries(districts).sort((a,b)=>b[1]-a[1])}}},{headers})
  }catch(e){console.error('[ADMIN DASHBOARD] Data temporarily unavailable');return NextResponse.json({error:'Não foi possível atualizar os dados reais. Tenta novamente.'},{status:503,headers})}
}
