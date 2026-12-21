import { publicForecast, type PublishedEdition } from './future-daily-edition'

/** ISO-style Monday ID, based on the Lisbon calendar date of the edition. */
export function futureWeekStart(date:string) {
  const d=new Date(date+'T00:00:00Z')
  const offset=(d.getUTCDay()+6)%7
  d.setUTCDate(d.getUTCDate()-offset)
  return d.toISOString().slice(0,10)
}
type Participant={uid:string;displayName:string}
type Choices={uid:string;day:string;choices:Record<string,number>}
export type WeeklyRow={rank:number;displayName:string;points:number}

/** Run only when publishing a weekly result snapshot, never on a player's request. */
export function buildWeeklyForecastRanking(week:string,editions:PublishedEdition[],players:Participant[],saved:Choices[],now:number):WeeklyRow[] {
  const valid=new Map(editions.filter(e=>futureWeekStart(e.id)===week).map(e=>[e.id,e]))
  const participants=new Map(players.map(p=>[p.uid,p.displayName.trim().slice(0,60)]))
  const scores=new Map<string,number>()
  const seen=new Set<string>()
  for(const entry of saved){
    const edition=valid.get(entry.day), name=participants.get(entry.uid)
    if(!edition||!name)continue
    for(const q of edition.questions){
      const chosen=entry.choices[q.id]
      if(!Number.isSafeInteger(chosen))continue
      const choiceKey=JSON.stringify([entry.uid,edition.id,q.id])
      if(seen.has(choiceKey))continue
      seen.add(choiceKey)
      const result=publicForecast(q,now,chosen).result
      if(result&&chosen===result.choice)scores.set(entry.uid,(scores.get(entry.uid)||0)+1)
    }
  }
  const candidates=[...scores].map(([uid,points])=>({displayName:participants.get(uid)!,points}))
    .sort((a,b)=>b.points-a.points||a.displayName.localeCompare(b.displayName,'pt-PT'))
  let rank=0
  return candidates.slice(0,25).map((row,i)=>{
    if(i===0||row.points!==candidates[i-1].points)rank=i+1
    return {...row,rank}
  })
}

/** Only the materialized public projection is returned; no UIDs or choices. */
export function readWeeklyProjection(raw:unknown):WeeklyRow[] {
  const rows=(raw as {rows?:unknown})?.rows
  if(!Array.isArray(rows))return []
  return rows.slice(0,25).flatMap(r=>r&&Number.isSafeInteger(r.rank)&&r.rank>=1&&r.rank<=25&&typeof r.displayName==='string'&&
    r.displayName.trim()&&!r.displayName.includes('@')&&r.displayName.length<=60&&Number.isSafeInteger(r.points)&&r.points>0&&r.points<=980
    ?[{rank:r.rank,displayName:r.displayName,points:r.points}]:[])
}
