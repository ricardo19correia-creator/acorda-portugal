import type { CompetitionQuestion } from '@/lib/competition-core'
export type RoyaleMode = '20' | '50' | 'weekly'
export type RoyaleAnswer = {round:number;choice:number;correct:boolean;elapsed:number}
export type RoyalePlayer = {uid:string;name:string;district:string;seed:number;status:'active'|'eliminated'|'left';answers:RoyaleAnswer[]}
export type RoyaleRoom = {id:string;mode:RoyaleMode;capacity:number;state:'waiting'|'playing'|'reveal'|'finished'|'cancelled';createdAt:number;startAt:number;expiresAt:number;deadline:number;roundStartedAt:number;round:number;players:RoyalePlayer[];questions:CompetitionQuestion[];winner:string|null;initialCount:number;rewarded:boolean;reason:string|null}
export const MIN_PLAYERS=4, ROUND_MS=20_000, REVEAL_MS=5000
export const activePlayers=(r:RoyaleRoom)=>r.players.filter(p=>p.status==='active')
export const isTerminal=(r:RoyaleRoom)=>r.state==='finished'||r.state==='cancelled'
export const answerFor=(p:RoyalePlayer,round:number)=>p.answers.find(a=>a.round===round)
export const correctCount=(p:RoyalePlayer)=>p.answers.filter(a=>a.correct).length
const correctTime=(p:RoyalePlayer)=>p.answers.filter(a=>a.correct).reduce((sum,a)=>sum+a.elapsed,0)
export function weeklySchedule(now:number){
  const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now))
  const date=new Date(day+'T20:00:00Z')
  date.setUTCDate(date.getUTCDate()+(7-date.getUTCDay())%7)
  const localHour=(d:Date)=>Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Lisbon',hour:'2-digit',hourCycle:'h23'}).format(d))
  const localStart=(d:Date)=>d.getTime()-(localHour(d)-20)*3600000
  let start=localStart(date)
  if(now>=start+30*60_000){date.setUTCDate(date.getUTCDate()+7);start=localStart(date)}
  return {id:'weekly_'+date.toISOString().slice(0,10),startAt:start,opensAt:start-10*60_000}
}
export function readyToAdvance(r:RoyaleRoom,now:number){
  if(r.state==='waiting')return now>=r.expiresAt||(r.mode!=='weekly'&&r.players.length>=r.capacity)||(now>=r.startAt&&r.players.length>=MIN_PLAYERS)
  if(r.state==='playing')return now>=r.deadline||activePlayers(r).every(p=>!!answerFor(p,r.round))
  if(r.state==='reveal')return now>=r.deadline
  return false
}
export function advanceRoyale(r:RoyaleRoom,now:number){
  if(!readyToAdvance(r,now))return false
  if(r.state==='waiting'){
    if(r.players.length<MIN_PLAYERS){r.state='cancelled';r.reason='Não houve jogadores suficientes.';return true}
    r.initialCount=r.players.length;r.state='playing';r.roundStartedAt=now;r.deadline=now+ROUND_MS;return true
  }
  if(r.state==='playing'){
    const active=activePlayers(r)
    for(const p of active)if(!answerFor(p,r.round))p.answers.push({round:r.round,choice:-1,correct:false,elapsed:ROUND_MS})
    active.sort((a,b)=>Number(!!answerFor(b,r.round)?.correct)-Number(!!answerFor(a,r.round)?.correct)||correctCount(b)-correctCount(a)||correctTime(a)-correctTime(b)||a.seed-b.seed||a.uid.localeCompare(b.uid))
    const survivorCount=Math.min(active.length,Math.max(1,Math.ceil(active.length/2)))
    for(const p of active.slice(survivorCount))p.status='eliminated'
    r.state='reveal';r.deadline=now+REVEAL_MS;return true
  }
  const survivors=activePlayers(r)
  if(survivors.length<=1||r.round>=r.questions.length-1){
    r.state='finished';r.winner=survivors.length===1?survivors[0].uid:null;r.reason=r.winner?'Resultado final':'Sem campeão';return true
  }
  r.round++;r.state='playing';r.roundStartedAt=now;r.deadline=now+ROUND_MS;return true
}
export function answerRoyale(r:RoyaleRoom,uid:string,round:unknown,choice:unknown,now:number){
  const p=r.players.find(p=>p.uid===uid)
  if(!p||p.status!=='active'||r.state!=='playing'||round!==r.round||now>=r.deadline||typeof choice!=='number'||!Number.isInteger(choice)||choice<0||choice>3||answerFor(p,r.round))return false
  p.answers.push({round:r.round,choice,correct:r.questions[r.round].correct===choice,elapsed:Math.min(ROUND_MS,Math.max(0,now-r.roundStartedAt))})
  return true
}
export function royaleView(r:RoyaleRoom,uid:string,now:number){
  const me=r.players.find(p=>p.uid===uid),q=r.questions[r.round],revealed=r.state==='reveal'||r.state==='finished'
  return {id:r.id,mode:r.mode,capacity:r.capacity,state:r.state,serverNow:now,startAt:r.startAt,expiresAt:r.expiresAt,deadline:r.deadline,round:r.round,total:r.questions.length,winner:r.winner,rewarded:r.rewarded,reason:r.reason,
    players:r.players.map(p=>({uid:p.uid,name:p.name,district:p.district,status:p.status,answered:!!answerFor(p,r.round),score:p.answers.filter(a=>a.correct&&(revealed||a.round<r.round)).length})),
    myStatus:me?.status||'left',selected:me?answerFor(me,r.round)?.choice??null:null,
    question:q&&['playing','reveal','finished'].includes(r.state)?{id:q.id,question:q.question,options:q.options,category:q.category}:null,
    reveal:q&&revealed?{correct:q.correct,explanation:q.explanation}:null}
}
