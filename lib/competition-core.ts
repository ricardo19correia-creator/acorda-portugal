/** Shared competition rules. No answers or privileged data belong in the client. */
export const LEAGUES = [
  {name:'Bronze',min:0,color:'#cd956c'}, {name:'Prata',min:1100,color:'#c9dfed'},
  {name:'Ouro',min:1250,color:'#efc968'}, {name:'Platina',min:1500,color:'#8ce3c6'},
  {name:'Diamante',min:1750,color:'#82ddff'}, {name:'Elite Portuguesa',min:2000,color:'#c6a9ff'},
  {name:'Mestre Nacional',min:2250,color:'#ff9f87'}, {name:'Lenda de Portugal',min:2500,color:'#ffdf84'},
] as const
export const leagueFor = (rating:number) => [...LEAGUES].reverse().find(l=>rating>=l.min) || LEAGUES[0]
export const PORTUGUESE_DISTRICTS = ['Aveiro','Beja','Braga','Bragança','Castelo Branco','Coimbra','Évora','Faro','Guarda','Leiria','Lisboa','Portalegre','Porto','Santarém','Setúbal','Viana do Castelo','Vila Real','Viseu','Açores','Madeira']
export const normalName = (s:unknown) => typeof s==='string'?s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase():''
export const districtFor = (s:unknown)=>PORTUGUESE_DISTRICTS.find(d=>normalName(d)===normalName(s)) || ''
export const lisbonDay = (now=Date.now())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Lisbon',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now))
export function weekFor(day=lisbonDay(),offset=0){
  const date=new Date(day+'T12:00:00Z')
  date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7)+7*offset)
  return date.toISOString().slice(0,10)
}
export function ratingChange(a:number,b:number,result:0|0.5|1){
  return Math.round(32*(result-1/(1+Math.pow(10,(b-a)/400))))
}
export type CompetitionQuestion={id:string;question:string;options:string[];correct:number;explanation:string;category:string}
export type PublicQuestion=Omit<CompetitionQuestion,'correct'|'explanation'>
export const publicQuestion=(q:CompetitionQuestion):PublicQuestion=>({id:q.id,question:q.question,options:q.options,category:q.category})
export type CompetitionAnswer={choice:number;correct:boolean;elapsed:number}
export type CompetitionPlayer={uid:string;name:string;district:string;rating:number;arena:string;answers:CompetitionAnswer[];heartbeat:number}
export type CompetitionMatch={id:string;kind:'ranked'|'friendly'|'ai';state:'waiting'|'playing'|'reveal'|'finished'|'cancelled';players:CompetitionPlayer[];participantIds:string[];questions:CompetitionQuestion[];round:number;deadline:number;createdAt:number;winner:string|null;reason:string|null;settled:boolean;rewards?:Record<string,{xp:number;coins:number;rating:number}>}
export const ROUND_MS=30_000, REVEAL_MS=4500, LEAVE_MS=45_000
export const scoreOf=(p:CompetitionPlayer)=>p.answers.filter(a=>a.correct).length
export function finishMatch(m:CompetitionMatch,reason:string,winner?:string|null){
  m.state='finished';m.reason=reason
  if(winner!==undefined)m.winner=winner
  else {const [a,b]=m.players;const diff=scoreOf(a)-scoreOf(b);m.winner=diff>0?a.uid:diff<0?b.uid:null}
}
export function advanceMatch(m:CompetitionMatch,now:number) {
  if(m.state==='waiting'){
    if(now-m.createdAt>15*60_000)m.state='cancelled'
    return
  }
  if(m.state==='finished'||m.state==='cancelled')return
  const absent=m.players.filter(p=>now-p.heartbeat>LEAVE_MS)
  if(absent.length){if(absent.length===2){m.state='cancelled';m.reason='Sem ligação dos dois jogadores'}else finishMatch(m,'Desistência ou perda de ligação',m.players.find(p=>p.uid!==absent[0].uid)!.uid);return}
  if(m.state==='reveal'){
    if(now<m.deadline)return
    if(m.round===m.questions.length-1){finishMatch(m,'Resultado final');return}
    m.round++;m.state='playing';m.deadline=now+ROUND_MS;return
  }
  if(m.state==='playing'){
    if(now>=m.deadline) for(const p of m.players) if(p.answers.length===m.round)p.answers.push({choice:-1,correct:false,elapsed:ROUND_MS})
    if(m.players.every(p=>p.answers.length>m.round)){m.state='reveal';m.deadline=now+REVEAL_MS}
  }
}
export function answerMatch(m:CompetitionMatch,uid:string,round:number,choice:number,now:number){
  const player=m.players.find(p=>p.uid===uid)
  if(!player||m.state!=='playing'||m.round!==round||now>=m.deadline||player.answers.length!==round||!Number.isInteger(choice)||choice<0||choice>3)return false
  player.answers.push({choice,correct:m.questions[round].correct===choice,elapsed:Math.max(0,Math.min(ROUND_MS,now-(m.deadline-ROUND_MS)))})
  return true
}
/** Never return future questions, the correct key before reveal, or the opponent's choice. */
export function matchView(m:CompetitionMatch,uid:string,now:number){
  const q=m.questions[m.round];const me=m.players.find(p=>p.uid===uid)
  const revealed=m.state==='reveal'||m.state==='finished'
  return {id:m.id,kind:m.kind,state:m.state,round:m.round,total:m.questions.length,deadline:m.deadline,serverNow:now,winner:m.winner,reason:m.reason,
    players:m.players.map(p=>({uid:p.uid,name:p.name,district:p.district,rating:p.rating,score:p.answers.filter((a,i)=>a.correct&&(revealed||i<m.round)).length,answered:p.answers.length>m.round,arena:p.arena})),
    question:q&&m.state!=='waiting'&&m.state!=='cancelled'?publicQuestion(q):null,
    selected:me?.answers[m.round]?.choice??null,
    reveal:revealed&&q?{correct:q.correct,explanation:q.explanation}:null,
    reward:m.rewards?.[uid]||null}
}
