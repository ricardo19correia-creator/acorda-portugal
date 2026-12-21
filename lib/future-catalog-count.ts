import type { Firestore } from 'firebase-admin/firestore'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { lisbonDate, parseOfficialEdition, isOpenFutureQuestion, type PublishedEdition } from '@/lib/future-daily-edition'

// Only the approved server edition is cached; individual selections and XP never are.
const editions=new Map<string,{until:number;value:Promise<PublishedEdition|null>}>()
export async function loadPublishedFutureEdition(id:string):Promise<PublishedEdition|null> {
  const now=Date.now(), previous=editions.get(id)
  if(previous&&previous.until>now)return previous.value
  if(editions.size>=30)editions.clear()
  const value=(getAdminFirestore() as Firestore).collection('futureDailyEditions').doc(id).get()
    .then(snap=>parseOfficialEdition(snap.data(),id)).catch(error=>{editions.delete(id);throw error})
  editions.set(id,{until:now+30_000,value})
  return value
}
export async function getOpenFutureCount(now:number):Promise<number> {
  if(process.env.FUTURE_DAILY_ENABLED!=='1')return 0
  const edition=await loadPublishedFutureEdition(lisbonDate(now))
  if(!edition||now<edition.opensAt)return 0
  return edition.questions.filter(q=>isOpenFutureQuestion(q,now)).length
}
