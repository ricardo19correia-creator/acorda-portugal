import type { Firestore } from 'firebase-admin/firestore'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { readFutureEditorialSeed } from './future-editorial-seed'
import { lisbonDate, parseOfficialEdition, isOpenFutureQuestion, type PublishedEdition } from '@/lib/future-daily-edition'

// Only the approved server edition is cached; individual selections and XP never are.
const editions=new Map<string,{until:number;value:Promise<PublishedEdition|null>}>()
export async function loadPublishedFutureEdition(id:string):Promise<PublishedEdition|null> {
  const now=Date.now(), previous=editions.get(id)
  if(previous&&previous.until>now)return previous.value
  if(editions.size>=30)editions.clear()
  const ref=(getAdminFirestore() as Firestore).collection('futureDailyEditions').doc(id)
  const value=ref.get().then(async snap=>{
    if(snap.exists)return parseOfficialEdition(snap.data(),id)
    const seed=readFutureEditorialSeed()
    if(!seed||seed.id!==id||now<seed.opensAt)return null
    try {
      await ref.create({...seed,editorialStatus:'approved'})
      return seed
    }catch(error){
      if((error as {code?:number})?.code===6)return parseOfficialEdition((await ref.get()).data(),id)
      throw error
    }
  }).catch(error=>{editions.delete(id);throw error})
  editions.set(id,{until:now+30_000,value})
  return value
}
/** Prefer the current edition. Keep the starter edition reachable until a new full edition is published. */
export async function loadCurrentFutureEdition(now:number) {
  const today=lisbonDate(now)
  const newest=await loadPublishedFutureEdition(today)
  if(newest&&now>=newest.opensAt)return newest
  const seed=readFutureEditorialSeed()
  if(!seed||seed.id>=today||now<seed.opensAt||!seed.questions.some(q=>isOpenFutureQuestion(q,now)))return null
  const existing=await loadPublishedFutureEdition(seed.id)
  return existing&&existing.questions.some(q=>isOpenFutureQuestion(q,now))?existing:null
}

export async function getOpenFutureCount(now:number):Promise<number> {
  if(process.env.FUTURE_DAILY_ENABLED!=='1')return 0
  const edition=await loadCurrentFutureEdition(now)
  if(!edition||now<edition.opensAt)return 0
  return edition.questions.filter(q=>isOpenFutureQuestion(q,now)).length
}
