export const FUTURE_TOPICS = [
 ['portugal','Portugal'],['futebol-portugues','Futebol Português'],['geografia','Geografia'],
 ['atualidade','Atualidade — Portugal e Mundo'],['cultura','Cultura, Artes e Património'],
 ['portugal-politico','Portugal Político'],['empresas-portuguesas','Empresas Portuguesas'],
 ['ciencia-tecnologia','Ciência e Tecnologia'],['personalidades','Personalidades'],
 ['mundo','Mundo'],['desporto','Desporto'],['musica','Música'],['cinema-tv','Cinema e Televisão'],
 ['desafio-visual','Desafio Visual'],
] as const
export const FORECASTS_PER_TOPIC=10
const DAY_MS=86_400_000
export const FUTURE_ARCHIVE_DAYS=180
export const FUTURE_RESULT_WINDOW_DAYS=150
export function futureArchiveStart(today:string):string {
  return new Date(Date.parse(today+'T00:00:00Z')-FUTURE_ARCHIVE_DAYS*DAY_MS).toISOString().slice(0,10)
}
type Topic=typeof FUTURE_TOPICS[number][0]
type Visual={kind:'image'|'video';url:string;source:string;rights:string;accessibleClue:string}
type Outcome={type:'official';choice:number;evidence:string;recordedAt:number}|{type:'cancelled';reason:string}
export type EditionQuestion={id:string;category:Topic;title:string;options:string[];criterion:string;source:string;closesAt:number;resolveBy:number;aiBaseline:{choice:number;rationale:string};outcome?:Outcome;visual?:Visual}
export type PublishedEdition={id:string;opensAt:number;status:'open';questions:EditionQuestion[]}
export type PublicForecast={id:string;category:Topic;title:string;options:string[];criterion:string;source:string;closesAt:number;resolveBy:number;status:'open'|'pending'|'resolved'|'cancelled';visual?:Visual;result?:{choice:number;evidence:string};aiChoice?:number;chosen?:number}
const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',day:'2-digit'})
export const lisbonDate=(epoch:number)=>day.format(epoch)
export function browseableDay(id:string,today:string) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(id))return false
  const proposed=Date.parse(id), current=Date.parse(today)
  return Number.isFinite(proposed)&&Number.isFinite(current)&&new Date(proposed).toISOString().slice(0,10)===id
    && proposed<=current && current-proposed<=FUTURE_ARCHIVE_DAYS*DAY_MS
}
const bounded=(s:unknown,n:number):s is string=>typeof s==='string'&&s.trim().length>0&&s.length<=n
const safeURL=(s:unknown):s is string=>{try{if(!bounded(s,500))return false;const u=new URL(s);return u.protocol==='https:'&&!!u.hostname&&!u.username&&!u.password}catch{return false}}
const int=(n:unknown):n is number=>Number.isSafeInteger(n)
const opt=(n:unknown,options:string[])=>int(n)&&n>=0&&n<options.length
const key=(s:string)=>s.normalize('NFKC').toLocaleLowerCase('pt-PT').trim().replace(/\s+/gu,' ')

/** Require a complete, explicitly official edition. Drafts and malformed data fail closed. */
export function parseOfficialEdition(value:unknown,expected:string):PublishedEdition|null {
  if(!value||typeof value!=='object')return null
  const raw=value as Partial<PublishedEdition>&{editorialStatus?:unknown}
  if(raw.editorialStatus!=='approved'||raw.status!=='open'||raw.id!==expected||!int(raw.opensAt)||raw.opensAt<0||raw.opensAt>8e15||
     lisbonDate(raw.opensAt)!==expected||!Array.isArray(raw.questions)||raw.questions.length!==140)return null
  const counts=new Map<string,number>(FUTURE_TOPICS.map(([k])=>[k,0]))
  const ids=new Set<string>(),titles=new Set<string>()
  for(const q of raw.questions){
    if(!q||!counts.has(q.category)||!bounded(q.id,80)||!/^[-a-z0-9]+$/.test(q.id)||ids.has(q.id)||!bounded(q.title,300)||titles.has(key(q.title))
      ||!Array.isArray(q.options)||q.options.length<2||q.options.length>6||q.options.some(t=>!bounded(t,160))||new Set(q.options.map(key)).size!==q.options.length
      ||!bounded(q.criterion,850)||!safeURL(q.source)||!int(q.closesAt)||!int(q.resolveBy)||!(raw.opensAt<q.closesAt&&q.closesAt<q.resolveBy&&q.resolveBy<=raw.opensAt+FUTURE_RESULT_WINDOW_DAYS*DAY_MS)
      ||!q.aiBaseline||!opt(q.aiBaseline.choice,q.options)||!bounded(q.aiBaseline.rationale,950))return null
    if(q.category==='desafio-visual'&&!q.visual)return null
    if(q.visual&&(!['image','video'].includes(q.visual.kind)||!safeURL(q.visual.url)||!safeURL(q.visual.source)||!bounded(q.visual.rights,250)||!bounded(q.visual.accessibleClue,350)))return null
    if(q.outcome&&!(q.outcome.type==='official'&&opt(q.outcome.choice,q.options)&&safeURL(q.outcome.evidence)&&int(q.outcome.recordedAt)&&q.outcome.recordedAt>=q.closesAt&&q.outcome.recordedAt<=q.resolveBy
      ||q.outcome.type==='cancelled'&&bounded(q.outcome.reason,350)))return null
    ids.add(q.id);titles.add(key(q.title));counts.set(q.category,counts.get(q.category)!+1)
  }
  if([...counts.values()].some(n=>n!==FORECASTS_PER_TOPIC))return null
  return {id:expected,opensAt:raw.opensAt,status:'open',questions:raw.questions}
}
export function isOpenFutureQuestion(q:{closesAt:number;outcome?:{type:string}}, now:number):boolean {
  return now<q.closesAt && q.outcome?.type!=='cancelled'
}
export function publicForecast(q:EditionQuestion,now:number,choice?:number):PublicForecast {
  const closed=now>=q.closesAt
  const result=closed&&q.outcome?.type==='official'&&q.outcome.recordedAt<=now?{choice:q.outcome.choice,evidence:q.outcome.evidence}:undefined
  const cancelled=q.outcome?.type==='cancelled'||closed&&now>=q.resolveBy&&!result
  return {
    id:q.id,category:q.category,title:q.title,options:q.options,criterion:q.criterion,source:q.source,closesAt:q.closesAt,resolveBy:q.resolveBy,
    ...(q.visual?{visual:{kind:q.visual.kind,url:q.visual.url,source:q.visual.source,rights:q.visual.rights,accessibleClue:q.visual.accessibleClue}}:{}),
    status:result?'resolved':cancelled?'cancelled':closed?'pending':'open',
    ...(closed?{aiChoice:q.aiBaseline.choice}:{}),...(result?{result}:{}),...(opt(choice,q.options)?{chosen:choice}:{}),
  }
}
