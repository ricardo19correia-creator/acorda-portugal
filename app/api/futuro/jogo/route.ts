import { NextResponse } from 'next/server'
import type { Firestore } from 'firebase-admin/firestore'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { browseableDay, FUTURE_TOPICS, lisbonDate, parseOfficialEdition, publicForecast, type PublishedEdition } from '@/lib/future-daily-edition'
import { futureWeekStart, readWeeklyProjection, type WeeklyRow } from '@/lib/future-week'
import { saveFuturePlayerPrediction, FutureSaveError } from '@/lib/future-xp-server'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store',Vary:'Authorization, Cookie'}
const json=(data:object,status=200)=>NextResponse.json(data,{status,headers})
const closed=()=>json({state:'coming_soon'})
const firestore=():Firestore=>getAdminFirestore() as Firestore
// Only the approved server edition is cached; individual selections and XP never are.
const editions=new Map<string,{until:number;value:Promise<PublishedEdition|null>}>()
async function load(id:string):Promise<PublishedEdition|null> {
  const now=Date.now(), previous=editions.get(id)
  if(previous&&previous.until>now)return previous.value
  if(editions.size>=30)editions.clear()
  const value=firestore().collection('futureDailyEditions').doc(id).get()
    .then(snap=>parseOfficialEdition(snap.data(),id)).catch(error=>{editions.delete(id);throw error})
  editions.set(id,{until:now+30_000,value})
  return value
}
const rankingCache=new Map<string,{until:number;value:Promise<WeeklyRow[]>}>()
function rankingFor(week:string){
  const now=Date.now(), previous=rankingCache.get(week)
  if(previous&&previous.until>now)return previous.value
  if(rankingCache.size>=8)rankingCache.clear()
  const value=firestore().collection('futureWeeklyRankings').doc(week).get()
    .then(snap=>readWeeklyProjection(snap.data())).catch(()=>{rankingCache.delete(week);return []})
  rankingCache.set(week,{until:now+60_000,value})
  return value
}
export async function GET(request:Request) {
  if(process.env.FUTURE_DAILY_ENABLED!=='1')return closed()
  const now=Date.now(), today=lisbonDate(now), id=new URL(request.url).searchParams.get('dia')||today
  if(!browseableDay(id,today))return json({error:'Edição inválida.'},400)
  try {
    const edition=await load(id)
    if(!edition||now<edition.opensAt)return closed()
    const auth=request.headers.get('authorization')
    const user=auth?await verifyPlayerSession(request):null
    if(auth&&!user)return json({error:'Não foi possível confirmar a sessão.'},401)
    const selections=user?(await firestore().doc(`users/${user.uid}/futurePredictions/${id}`).get()).get('choices')||{}:{}
    const questions=edition.questions.map(q=>publicForecast(q,now,selections[q.id]))
    const week=futureWeekStart(id), ranking=await rankingFor(week)
    return json({state:'daily',day:id,serverNow:now,themes:FUTURE_TOPICS,questions,week,ranking})
  }catch{return json({error:'Não foi possível carregar as previsões. Tenta novamente.'},503)}
}
export async function POST(request:Request) {
  if(process.env.FUTURE_DAILY_ENABLED!=='1')return json({error:'A participação ainda está fechada.'},409)
  const user=await verifyPlayerSession(request)
  if(!user)return json({error:'Inicia sessão para guardar a previsão.'},401)
  const body=await request.json().catch(()=>null)
  if(typeof body?.day!=='string'||typeof body?.questionId!=='string'||!Number.isSafeInteger(body?.choice)||
    !browseableDay(body.day,lisbonDate(Date.now())))return json({error:'Previsão inválida.'},400)
  try {
    const edition=await load(body.day)
    if(!edition)return json({error:'Esta edição não está disponível.'},409)
    return json(await saveFuturePlayerPrediction(firestore(),user.uid,edition,body.questionId,body.choice))
  } catch(error) {
    if(error instanceof FutureSaveError){
      if(error.reason==='invalid')return json({error:'Essa opção não existe.'},400)
      if(error.reason==='account')return json({error:'O perfil não está disponível.'},403)
      return json({error:'A previsão já fechou.'},409)
    }
    return json({error:'Não foi possível guardar a previsão. Tenta novamente.'},503)
  }
}
