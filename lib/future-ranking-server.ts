import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import { browseableDay, lisbonDate, parseOfficialEdition, type EditionQuestion } from './future-daily-edition'
import { buildWeeklyForecastRanking, readWeeklyProjection, futureWeekStart } from './future-week'

export class FutureResultError extends Error {
  constructor(public readonly status: number, message:string) { super(message) }
}
const limit=3500
const weekDays=(week:string)=>Array.from({length:7},(_,i)=>new Date(Date.parse(week+'T00:00:00Z')+i*86400000).toISOString().slice(0,10))
const safeEvidence=(value:unknown):value is string=>{
  if(typeof value!=='string'||value.length>500)return false
  try {const u=new URL(value);return u.protocol==='https:'&&!!u.hostname&&!u.username&&!u.password} catch {return false}
}
const errConflict=()=>new FutureResultError(409,'A edição mudou durante a verificação. Tenta novamente.')

/** Editor-authenticated callers only. No scores or points are accepted from the request. */
export async function registerFutureResult(db:Firestore, payload:unknown,now=Date.now(),actorUid?:string){
  const raw=payload as {day?:unknown;questionId?:unknown;choice?:unknown;evidence?:unknown;reason?:unknown;outcome?:unknown}
  if(!raw||typeof raw.day!=='string'||!browseableDay(raw.day,lisbonDate(now))||typeof raw.questionId!=='string'||!/^[-a-z0-9]{1,80}$/.test(raw.questionId))
    throw new FutureResultError(400,'Edição ou pergunta inválida.')
  const day=raw.day,week=futureWeekStart(day),questionId=raw.questionId
  const days=weekDays(week).filter(d=>d<=lisbonDate(now))
  const dayRefs=days.map(d=>db.collection('futureDailyEditions').doc(d))
  const existing=await db.getAll(...dayRefs)
  const target=existing.find(doc=>doc.id===day)
  const edition=target&&parseOfficialEdition(target.data(),day)
  const question=edition?.questions.find(q=>q.id===questionId)
  if(!target||!edition||!question)throw new FutureResultError(404,'Edição oficial ou pergunta não encontrada.')
  if(now<question.closesAt||now>question.resolveBy)throw new FutureResultError(409,'O resultado só pode ser registado após o fecho e dentro do prazo.')
  let outcome:NonNullable<EditionQuestion['outcome']>
  if(raw.outcome==='cancelled'&&typeof raw.reason==='string'&&raw.reason.trim()&&raw.reason.length<=350)
    outcome={type:'cancelled',reason:raw.reason.trim()}
  else if(raw.outcome==='official'&&typeof raw.choice==='number'&&Number.isInteger(raw.choice)&&raw.choice>=0&&raw.choice<question.options.length&&safeEvidence(raw.evidence))
    outcome={type:'official',choice:raw.choice,evidence:raw.evidence,recordedAt:now}
  else throw new FutureResultError(400,'Indica uma opção e uma fonte verificável, ou um motivo de anulação.')
  if(question.outcome){
    const same=question.outcome.type==='official'&&outcome.type==='official'&&question.outcome.choice===outcome.choice&&question.outcome.evidence===outcome.evidence||
      question.outcome.type==='cancelled'&&outcome.type==='cancelled'&&question.outcome.reason===outcome.reason
    if(!same)throw new FutureResultError(409,'Já existe um resultado oficial. Não foi alterado.')
    const snap=await db.collection('futureWeeklyRankings').doc(week).get()
    return {week,questionId,rows:readWeeklyProjection(snap.data()),unchanged:true}
  }
  const questions=edition.questions.map(q=>q.id===questionId?{...q,outcome}:q)
  const editions=existing.flatMap(doc=>{const parsed=parseOfficialEdition(doc.data(),doc.id);return parsed?[doc.id===day?{...parsed,questions}:parsed]:[]})
  const members=await db.collection('futureWeekParticipation').doc(week).collection('players').limit(limit+1).get()
  if(members.size>limit)throw new FutureResultError(409,'O ranking excede o limite seguro deste processamento; nenhum resultado foi escrito.')
  const readRefs=members.docs.flatMap(member=>days.filter(day=>member.get('days')?.[day]===true)
    .map(day=>db.collection('users').doc(member.id).collection('futurePredictions').doc(day)))
  const selections:{uid:string;day:string;choices:Record<string,number>}[]=[]
  for(let i=0;i<readRefs.length;i+=100){
    const reads=await db.getAll(...readRefs.slice(i,i+100),{fieldMask:['edition','choices']})
    for(const doc of reads){
      const holder=doc.ref.parent.parent,data=doc.data()
      if(holder&&data?.edition===doc.id&&data.choices&&typeof data.choices==='object')
        selections.push({uid:holder.id,day:doc.id,choices:data.choices as Record<string,number>})
    }
  }
  // Read only the public display names of players who could score, never load unrelated profiles.
  const possible=new Map<string,Set<string>>()
  for(const e of editions)possible.set(e.id,new Set(e.questions.filter(q=>q.outcome?.type==='official'&&q.closesAt<=now&&q.outcome.recordedAt<=now).map(q=>q.id)))
  const uids=[...new Set(selections.filter(s=>Object.keys(s.choices).some(id=>possible.get(s.day)?.has(id))).map(x=>x.uid))]
  const players:{uid:string;displayName:string}[]=[]
  for(let i=0;i<uids.length;i+=100){
    const names=await db.getAll(...uids.slice(i,i+100).map(uid=>db.collection('publicProfiles').doc(uid)),{fieldMask:['displayName']})
    for(const n of names){
      const name=n.get('displayName')
      if(typeof name==='string'&&name.trim()&&!name.includes('@'))players.push({uid:n.id,displayName:name})
    }
  }
  const rows=buildWeeklyForecastRanking(week,editions,players,selections,now)
  await db.runTransaction(async tx=>{
    const latest=await tx.getAll(...dayRefs)
    if(latest.some((doc,i)=>doc.exists!==existing[i].exists||(doc.updateTime?.isEqual(existing[i].updateTime!)===false)))throw errConflict()
    tx.update(target.ref,{questions,updatedAt:FieldValue.serverTimestamp()})
    tx.set(db.collection('futureWeeklyRankings').doc(week),{rows,updatedAt:FieldValue.serverTimestamp()})
    if(actorUid)tx.create(db.collection('adminAuditLogs').doc(),{
      actorUid,action:'future_result_recorded',entity:'future_prediction',entityId:day+'/'+questionId,
      status:outcome.type,timestamp:new Date(now).toISOString(),
    })
  })
  return {week,questionId,rows,unchanged:false}
}
