/** Daily mission catalogue, Lisbon civil-day clock and match-based progress. No browser/DB dependencies. */
export type DailyMissionType = 'questions' | 'correct' | 'matches' | 'streak' | 'classic' | 'maluco' | 'visual'
export interface DailyMissionDefinition {
  id: string; title: string; description: string; target: number; xpReward: number; coinsReward: number
  icon: 'target' | 'flame' | 'brain' | 'award' | 'zap'
  type: DailyMissionType; highlightColor: string
}
export interface DailyMissionWithProgress extends DailyMissionDefinition {
  progress: number; isComplete: boolean; isClaimed: boolean; percentage: number
}
export interface MissionMatch {
  id: string; mode: 'classic' | 'maluco' | 'visual' | 'duel' | 'event' | 'other'
  answered: number; correct: number; bestStreak: number; completed: boolean
}
export interface MissionBoard {
  date: string; resetsAt: number; serverNow: number; missions: DailyMissionWithProgress[]
}
const groups: DailyMissionType[] = ['questions','correct','matches','streak','classic','maluco','visual']
const groupConfigs: Record<DailyMissionType, { targets: number[]; title: (n: number) => string; description: (n: number) => string; icon: DailyMissionDefinition['icon']; color: string; xp: (n: number) => number }> = {
  questions: { targets:[10,15,20,25,30], title:n=>`Responder a ${n} Perguntas`,description:n=>`Responde a ${n} perguntas em qualquer modo de jogo hoje.`,icon:'target',color:'emerald',xp:n=>n*10 },
  correct: { targets:[5,8,12,16,20],title:n=>`Somar ${n} Respostas Certas`,description:n=>`Acerta ${n} perguntas em partidas concluídas hoje.`,icon:'brain',color:'cyan',xp:n=>n*15 },
  matches: { targets:[1,2,3,4],title:n=>`Concluir ${n} ${n===1?'Partida':'Partidas'}`,description:n=>`Termina ${n} ${n===1?'partida completa':'partidas completas'} em qualquer arena hoje.`,icon:'award',color:'emerald',xp:n=>50+n*50 },
  streak: { targets:[2,3,4,5,6],title:n=>`Acertar ${n} Seguidas`,description:n=>`Acerta ${n} respostas consecutivas na mesma partida hoje.`,icon:'flame',color:'amber',xp:n=>n*30 },
  classic: { targets:[1,2,3],title:n=>n===1?'Desafio Clássico':`${n} Arenas Clássicas`,description:n=>`Conclui ${n} ${n===1?'partida':'partidas'} no Desafio Nacional (modo clássico) hoje.`,icon:'award',color:'amber',xp:n=>60+n*60 },
  maluco: { targets:[1,2,3],title:n=>n===1?'Sobreviver ao Caos':`${n} Desafios Malucos`,description:n=>`Termina ${n} ${n===1?'partida':'partidas'} no Modo Maluco hoje.`,icon:'zap',color:'amber',xp:n=>60+n*60 },
  visual: { targets:[1,2,3],title:n=>n===1?'Olho de Águia':`${n} Desafios Visuais`,description:n=>`Conclui ${n} ${n===1?'partida':'partidas'} no Desafio Visual hoje.`,icon:'target',color:'cyan',xp:n=>60+n*60 },
}
export const OFFICIAL_DAILY_MISSIONS: DailyMissionDefinition[] = groups.flatMap(type => {
  const config = groupConfigs[type]
  return config.targets.map(target => ({
    id: `daily_${type}_${target}`, title:config.title(target),description:config.description(target),target,
    xpReward:config.xp(target), coinsReward:Math.round(config.xp(target)/2),icon:config.icon,type,highlightColor:config.color,
  }))
})
export const LEGACY_MISSION_IDS = ['daily_questions_10','daily_streak_5','daily_matches_3']
const catalogue = new Map(OFFICIAL_DAILY_MISSIONS.map(m=>[m.id,m]))
export function missionById(id: string) { return catalogue.get(id) }
function hash(text: string): number {
  let n=2166136261
  for (let i=0;i<text.length;i++) { n ^= text.charCodeAt(i); n=Math.imul(n,16777619) }
  return n>>>0
}
function rng(seed:string) {
  let n=hash(seed) || 1
  return (length:number)=> { n ^= n<<13; n ^= n>>>17; n ^= n<<5; return (n>>>0)%length }
}
/** A randomized per-account rotation over seven mission types. Three distinct
 * types, no adjacent-day repetitions; targets and presentation vary by date.
 * The server persists the selected IDs, so reloads never reroll a board. */
export function selectDailyMissions(uid:string,date:string): DailyMissionDefinition[] {
  const shuffled=[...groups], next=rng('ap-mission-groups-v1:'+uid)
  for(let i=shuffled.length-1;i>0;i--){const j=next(i+1);[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]}
  const index=Math.floor(Date.parse(date+'T00:00:00Z')/86400000)
  const offset=((index*3)%shuffled.length+shuffled.length)%shuffled.length
  const pick=rng('ap-missions-v1:'+uid+':'+date)
  return [0,1,2].map(i=>{
    const candidates=OFFICIAL_DAILY_MISSIONS.filter(m=>m.type===shuffled[(offset+i)%shuffled.length])
    return candidates[pick(candidates.length)]
  })
}
const dateFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',day:'2-digit'})
export function lisbonDate(ms:number|Date=Date.now()):string {
  const parts=dateFormatter.formatToParts(typeof ms==='number'?new Date(ms):ms)
  const part=(type:string)=>parts.find(p=>p.type===type)?.value || ''
  return `${part('year')}-${part('month')}-${part('day')}`
}
function midnight(date:string):number {
  const center=Date.parse(date+'T00:00:00Z')
  let low=center-4*3600000, high=center+4*3600000
  while(high-low>1){const mid=Math.floor((high+low)/2);if(lisbonDate(mid)<date)low=mid;else high=mid}
  return high
}
// Use actual instants, not device timezone or a fixed 86,400-second offset.
// A Lisbon DST transition is a 23/25-hour civil day.
export function lisbonDay(now=Date.now()) {
  const date=lisbonDate(now)
  const tomorrow=new Date(Date.parse(date+'T00:00:00Z')+86400000).toISOString().slice(0,10)
  return {date, startsAt:midnight(date), resetsAt:midnight(tomorrow), serverNow:now}
}
export function formatMissionCountdown(resetsAt:number, now=Date.now()) {
  const seconds=Math.max(0,Math.ceil((resetsAt-now)/1000))
  const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=seconds%60
  return `${h}h ${String(m).padStart(2,'0')}m ${String(s).padStart(2,'0')}s`
}
export const boundedInt=(v:unknown,max=1000000)=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(max,Math.floor(v))):0
export function classifyMissionMode(gameType:unknown,category:unknown):MissionMatch['mode'] {
  if(gameType==='1v1'||gameType==='duel_1v1')return 'duel'
  if(gameType==='event')return 'event'
  const slug=typeof category==='string'?category.toLowerCase():''
  if(['modo-maluco','maluco','modo_maluco','perguntas-idiotas'].includes(slug))return 'maluco'
  if(slug==='desafio-visual')return 'visual'
  if(['desafio-nacional','classico','clássico','classic'].includes(slug))return 'classic'
  return 'other'
}
export function missionMatch(id:string,gameType:unknown,category:unknown,answered:unknown,correct:unknown,streak:unknown,completed=true):MissionMatch {
  const n=boundedInt(answered,100)
  const c=boundedInt(correct,n)
  return {id,mode:classifyMissionMode(gameType,category),answered:n,correct:c,bestStreak:boundedInt(streak,c),completed}
}
export function missionProgress(definitions:DailyMissionDefinition[],matches:MissionMatch[],claimed:Record<string,unknown>):DailyMissionWithProgress[] {
  const unique=new Map(matches.map(m=>[m.id,m]))
  const total:Record<DailyMissionType,number>={questions:0,correct:0,matches:0,streak:0,classic:0,maluco:0,visual:0}
  for (const match of unique.values()) {
    total.questions+=boundedInt(match.answered,100)
    total.correct+=boundedInt(match.correct,match.answered)
    total.streak=Math.max(total.streak,boundedInt(match.bestStreak,match.correct))
    if(match.completed){total.matches++;if(match.mode==='classic'||match.mode==='maluco'||match.mode==='visual')total[match.mode]++}
  }
  return definitions.map(m=>{
    const progress=Math.min(m.target,total[m.type])
    const isClaimed=claimed[m.id]===true
    return {...m,progress,isComplete:progress>=m.target,isClaimed,percentage:Math.min(100,Math.round(progress/m.target*100))}
  })
}
export function countSelectedAnswers(answers:readonly {selectedOption?:unknown}[]):number {
  return answers.filter(a=>typeof a?.selectedOption==='string'&&['A','B','C','D'].includes(a.selectedOption)).length
}

export function uniqueMissionAnswers<T extends {questionId?:unknown}>(answers:readonly T[]):T[] {
  const ids=new Set<string>()
  return answers.filter(a=>{
    const id=String(a?.questionId??'')
    if(!id||ids.has(id))return false
    ids.add(id);return true
  })
}
