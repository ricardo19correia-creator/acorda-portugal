import { randomBytes, randomInt } from 'node:crypto'
import { FieldValue, type Firestore, type Transaction, type DocumentSnapshot } from 'firebase-admin/firestore'
import { selectFreshQuestions } from '@/lib/question-system/fresh-selection'
import { QuestionRegistry } from '@/lib/question-system/registry'
import { extractUserCoins, extractUserXp, getCanonicalBalancePayload } from '@/lib/economy-helpers'
import { calculateLevelProgress } from '@/lib/progression'
import { journeyRef, saveVerifiedMastery } from '@/lib/journey-server'
import { advanceMatch, answerMatch, districtFor, finishMatch, leagueFor, lisbonDay, matchView, publicQuestion, ratingChange, scoreOf, weekFor, ROUND_MS, PORTUGUESE_DISTRICTS, type CompetitionMatch, type CompetitionPlayer, type CompetitionQuestion, type CompetitionAnswer } from '@/lib/competition-core'

import { finishLiveRival, liveGhostsEnabled, liveRivalRef, reserveLiveRival } from '@/lib/competition-ghost-live'
import { GHOST_POOL_SIZE } from '@/lib/duel-ghost-availability'
import { tickCompetitionGhostInPilot } from '@/lib/duel-ghost-pilot'
import { assignmentRef, availableStagedGhosts, chooseStagedGhost, ghostsEnabled, GHOST_FALLBACK_MS, type GhostAssignment } from '@/lib/competition-ghost-staging'

const profileRef=(db:Firestore,uid:string)=>db.collection('competitionProfiles').doc(uid)
const ticketRef=(db:Firestore,uid:string)=>db.collection('competitionTickets').doc(uid)
const roomRef=(db:Firestore,id:string)=>db.collection('competitionMatches').doc(id)
const weekRef=(db:Firestore,week:string)=>db.collection('competitionWeeks').doc(week)
const userRef=(db:Firestore,uid:string)=>db.collection('users').doc(uid)
const validCode=(value:unknown)=>typeof value==='string'&&/^[A-Z0-9]{12}$/.test(value)
const code=()=>randomBytes(6).toString('hex').toUpperCase()
const num=(v:unknown,f=0)=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.floor(v)):f
function nameFrom(d:any,uid:string){const name=String(d?.username||d?.displayName||d?.name||'').trim().slice(0,50);return !name||name.toLowerCase()==='jogador'?'Jogador · '+uid.slice(-5):name}
function playerFrom(uid:string,d:any,c:any,now:number):CompetitionPlayer{
  return {uid,name:nameFrom(d,uid),district:districtFor(d?.district||d?.representedDistrict||d?.region),rating:num(c?.rating,1000),arena:typeof d?.equippedArena==='string'?d.equippedArena:'arena_terreiro_dourado',answers:[],heartbeat:now}
}
function selectQuestions(n:number,seen:ReadonlySet<string>=new Set()):CompetitionQuestion[]{
  const pool=QuestionRegistry.getInstance().getJogarTudo().filter(q=>Array.isArray(q.options)&&q.options.length===4&&q.options.every(o=>typeof o==='string'&&o.trim())&&new Set(q.options).size===4&&Number.isInteger(q.correctAnswer)&&q.correctAnswer>=0&&q.correctAnswer<=3&&q.category!=='desafio-visual'&&!q.image)
  if(pool.length<n)throw new Error('Banco de perguntas temporariamente indisponível.')
  const chosen:CompetitionQuestion[]=[], ids=new Set<string>(), categories=new Set<string>()
  for(const q of selectFreshQuestions(pool,n,seen,true)){
    const options=q.options.map((text,i)=>({text,i}))
    for(let i=options.length-1;i>0;i--){const j=randomInt(i+1);[options[i],options[j]]=[options[j],options[i]]}
    chosen.push({id:String(q.id),question:q.question,options:options.map(o=>o.text),correct:options.findIndex(o=>o.i===q.correctAnswer),explanation:String(q.explanation||'Resposta correta: '+q.options[q.correctAnswer]),category:q.category})
  }
  if(chosen.length!==n)throw new Error('Não foi possível preparar as perguntas.')
  return chosen
}
function credit(tx:Transaction,db:Firestore,uid:string,snap:DocumentSnapshot,xp:number,coins:number,receipt:string,reason:string,extra:Record<string,any>={}){
  if(!snap.exists)return
  const data=snap.data()!,balance=extractUserCoins(data)+coins,newXp=extractUserXp(data)+xp,level=calculateLevelProgress(newXp).currentLevel.level
  tx.update(userRef(db,uid),{...getCanonicalBalancePayload(balance),xp:newXp,level,'stats.totalXp':newXp,...extra,updatedAt:FieldValue.serverTimestamp()})
  tx.set(db.collection('publicProfiles').doc(uid),{uid,xp:newXp,level,updatedAt:FieldValue.serverTimestamp()},{merge:true})
  if(coins>0)tx.set(userRef(db,uid).collection('transactions').doc(receipt),{id:receipt,userId:uid,type:'earn',amount:coins,reason,createdAt:FieldValue.serverTimestamp()})
  if(xp>0)tx.set(userRef(db,uid).collection('xp_transactions').doc(receipt),{id:receipt,userId:uid,amount:xp,sourceType:'competition',sourceId:receipt,createdAt:FieldValue.serverTimestamp()})
}
function recordWeek(tx:Transaction,db:Firestore,week:string,p:CompetitionPlayer,points:number){
  if(!p.district)return
  tx.set(weekRef(db,week).collection('districts').doc(p.district),{name:p.district,points:FieldValue.increment(points),entries:FieldValue.increment(1)},{merge:true})
  tx.set(weekRef(db,week).collection('players').doc(p.uid),{uid:p.uid,name:p.name,district:p.district,points:FieldValue.increment(points),entries:FieldValue.increment(1)},{merge:true})
}
/** Only the server writes competition state, and final settlement reads before writing. */
async function settle(tx:Transaction,db:Firestore,m:CompetitionMatch,now:number){
  if(m.state!=='finished'||m.settled)return
  const [a,b]=m.players;if(!a||!b)return
  const docs=await Promise.all(m.players.map(async p=>({p,user:await tx.get(userRef(db,p.uid)),cp:await tx.get(profileRef(db,p.uid)),journey:await tx.get(journeyRef(db,p.uid))})))
  m.rewards={}
  for(const {p,user,cp,journey} of docs){
    if(!user.exists)continue
    const other=p.uid===a.uid?b:a, won=m.winner===p.uid,draw=m.winner===null
    const result:0|0.5|1=draw?0.5:won?1:0
    const previous=num(cp.data()?.rating,1000),otherRating=num(docs.find(d=>d.p.uid===other.uid)?.cp.data()?.rating,1000)
    const ranked=m.kind==='ranked'&&m.players.every(player=>player.answers.filter(a=>a.choice>=0).length>=3)
    const rating=ranked?Math.max(0,Math.min(3000,previous+ratingChange(previous,otherRating,result))):previous
    // A conceded game with no actual answers does not mint XP or coins.
    const realAnswers=p.answers.filter(a=>a.choice>=0).length
    const eligible=ranked&&realAnswers>=3
    const xp=eligible?(won?300:draw?150:100)+15*scoreOf(p):0,coins=eligible?(won?15:draw?10:5)+scoreOf(p):0
    if(ranked){
      tx.set(profileRef(db,p.uid),{uid:p.uid,name:p.name,district:p.district,rating,wins:FieldValue.increment(won?1:0),losses:FieldValue.increment(!won&&!draw?1:0),draws:FieldValue.increment(draw?1:0),games:FieldValue.increment(1)},{merge:true})
      credit(tx,db,p.uid,user,xp,coins,'comp_'+m.id,'Liga Portuguesa 1v1',{competitionRating:rating, wins1v1:FieldValue.increment(won?1:0), losses1v1:FieldValue.increment(!won&&!draw?1:0), draws1v1:FieldValue.increment(draw?1:0),gamesPlayed:FieldValue.increment(1),'stats.totalDuels':FieldValue.increment(1),'stats.duelsWon':FieldValue.increment(won?1:0),'stats.duelsLost':FieldValue.increment(!won&&!draw?1:0),'stats.duelsDrawn':FieldValue.increment(draw?1:0),'stats.totalGames':FieldValue.increment(1),'stats.totalQuestions':FieldValue.increment(p.answers.length),'stats.correctAnswers':FieldValue.increment(scoreOf(p))})
      tx.set(db.collection('publicProfiles').doc(p.uid),{competitionRating:rating,wins1v1:FieldValue.increment(won?1:0),losses1v1:FieldValue.increment(!won&&!draw?1:0),draws1v1:FieldValue.increment(draw?1:0),gamesPlayed:FieldValue.increment(1)},{merge:true})
      saveVerifiedMastery(tx,db,p.uid,journey,p.answers.map((a,i)=>({questionId:m.questions[i].id,isCorrect:a.correct})))
    }
    tx.set(profileRef(db,p.uid).collection('history').doc(m.id),{opponent:other.name,opponentUid:other.uid,kind:m.kind,date:now,score:scoreOf(p),opponentScore:scoreOf(other),result:draw?'Empate':won?'Vitória':'Derrota'})
    m.rewards[p.uid]={xp,coins,rating}
  }
  m.settled=true
}
export async function matchmaking(db:Firestore,uid:string,action:string,body:any,clock=Date.now){
  const mine=ticketRef(db,uid)
  return db.runTransaction(async tx=>{
    const now=clock()
    const [ticket,user,cp]=await Promise.all([tx.get(mine),tx.get(userRef(db,uid)),tx.get(profileRef(db,uid))])
    if(!user.exists)throw new Error('Completa primeiro o teu perfil.')
    const t=ticket.data(),player=playerFrom(uid,user.data(),cp.data(),now)
    if(t?.room){
      const existing=await tx.get(roomRef(db,t.room))
      const m=existing.data() as CompetitionMatch|undefined
      if(m&&m.participantIds.includes(uid)&&!['finished','cancelled'].includes(m.state)){
        if(action==='cancel'&&m.state==='waiting'){m.state='cancelled';tx.set(existing.ref,m);tx.delete(mine);return {state:'idle'}}
        return {state:'room',match:matchView(m,uid,now)}
      }
    }
    if(action==='cancel'||action==='resume'){tx.delete(mine);return {state:'idle'}}
    if(action==='create'){
      const id=code(),m:CompetitionMatch={id,kind:'friendly',state:'waiting',players:[player],participantIds:[uid],questions:selectQuestions(10,new Set<string>(user.data()?.answeredQuestionIds||[])),round:0,deadline:0,createdAt:now,winner:null,reason:null,settled:false}
      tx.create(roomRef(db,id),m);tx.set(mine,{room:id,state:'room',heartbeat:now})
      return {state:'room',match:matchView(m,uid,now)}
    }
    if(action==='join'){
      const id=String(body.code||'').trim().toUpperCase()
      if(!validCode(id))throw new Error('Código de sala inválido.')
      const room=await tx.get(roomRef(db,id)),m=room.data() as CompetitionMatch|undefined
      if(!m||m.kind!=='friendly'||m.state!=='waiting'||m.participantIds.includes(uid)||now-m.createdAt>15*60_000)throw new Error('Sala indisponível ou expirada.')
      const host=await tx.get(userRef(db,m.players[0].uid))
      const seen=new Set<string>([...(host.data()?.answeredQuestionIds||[]),...(user.data()?.answeredQuestionIds||[])])
      m.questions=selectQuestions(10,seen)
      for(const playerId of [m.players[0].uid,uid])tx.update(userRef(db,playerId),{answeredQuestionIds:FieldValue.arrayUnion(...m.questions.map(q=>q.id))})
      m.players[0].heartbeat=now;m.players.push(player);m.participantIds.push(uid);m.state='playing';m.deadline=now+ROUND_MS+3000
      tx.set(room.ref,m);tx.set(mine,{room:id,state:'room',heartbeat:now});return {state:'room',match:matchView(m,uid,now)}
    }
    // One ticket per account. Real opponents always get the first match attempt.
    const searching=await tx.get(db.collection('competitionTickets').where('state','==','search').limit(100))
    const joined=t?.state==='search'&&now-num(t.heartbeat)<15_000?num(t.joined,now):now
    const window=now-joined>12_000?350:150
    const candidate=searching.docs.filter(d=>d.id!==uid&&now-num(d.data().heartbeat)<15_000&&Math.abs(num(d.data().rating,1000)-player.rating)<=window).sort((a,b)=>num(a.data().joined)-num(b.data().joined))[0]
    if(candidate){
      const [other,otherCp]=await Promise.all([tx.get(userRef(db,candidate.id)),tx.get(profileRef(db,candidate.id))])
      if(other.exists){
        const opponent=playerFrom(candidate.id,other.data(),otherCp.data(),now),id=code()
        const m:CompetitionMatch={id,kind:'ranked',state:'playing',players:[opponent,player],participantIds:[opponent.uid,uid],questions:selectQuestions(10,new Set<string>([...(user.data()?.answeredQuestionIds||[]),...(other.data()?.answeredQuestionIds||[])])),round:0,deadline:now+ROUND_MS+3000,createdAt:now,winner:null,reason:null,settled:false}
        for(const playerId of m.participantIds)tx.update(userRef(db,playerId),{answeredQuestionIds:FieldValue.arrayUnion(...m.questions.map(q=>q.id))})
        tx.create(roomRef(db,id),m);tx.set(mine,{room:id,state:'room',heartbeat:now});tx.set(candidate.ref,{room:id,state:'room',heartbeat:now})
        return {state:'room',match:matchView(m,uid,now)}
      }
    }
    if(liveGhostsEnabled() && body.allowAi===true && action==='search' && t?.state==='search' && now-joined>=GHOST_FALLBACK_MS){
      const rival=await reserveLiveRival(db,tx,now,uid)
      if(rival){
        const id=code()
        const questions=selectQuestions(10,new Set<string>(user.data()?.answeredQuestionIds||[]))
        const m:CompetitionMatch={id,kind:'ai',state:'playing',players:[rival.opponent,player],
          participantIds:[rival.opponent.uid,uid],questions,round:0,deadline:now+ROUND_MS+3000,
          createdAt:now,winner:null,reason:null,settled:false}
        tx.create(assignmentRef(db,id),{ghost:rival.ghost,seed:rival.seed})
        tx.set(rival.ref,{roomId:id,lastAssignedAt:now},{merge:true})
        tx.create(roomRef(db,id),m);tx.set(mine,{room:id,state:'room',heartbeat:now})
        return {state:'room',match:matchView(m,uid,now)}
      }
    }
    if(!liveGhostsEnabled() && ghostsEnabled() && action==='search' && t?.state==='search' && now-joined>=GHOST_FALLBACK_MS){
      const rival=await chooseStagedGhost(tx,db,now)
      if(rival){
        const opponent=playerFrom(rival.snapshot.id,rival.user.data(),rival.cp.data(),now),id=code()
        const seen=new Set<string>([...(user.data()?.answeredQuestionIds||[]),...(rival.user.data()?.answeredQuestionIds||[])])
        const questions=selectQuestions(10,seen)
        const m:CompetitionMatch={id,kind:'ranked',state:'playing',players:[opponent,player],
          participantIds:[opponent.uid,uid],questions,round:0,deadline:now+ROUND_MS+3000,
          createdAt:now,winner:null,reason:null,settled:false}
        const { identity, state, skill }=rival.ghost
        const assignment:GhostAssignment={ghost:{identity,state,skill},seed:randomBytes(32).toString('hex')}
        tx.create(assignmentRef(db,id),assignment)
        tx.update(rival.snapshot.ref,{roomId:id,lastAssignedAt:now})
        for(const playerId of m.participantIds)tx.update(userRef(db,playerId),{answeredQuestionIds:FieldValue.arrayUnion(...questions.map(q=>q.id))})
        tx.create(roomRef(db,id),m);tx.set(mine,{room:id,state:'room',heartbeat:now})
        return {state:'room',match:matchView(m,uid,now)}
      }
    }
    tx.set(mine,{state:'search',rating:player.rating,joined,heartbeat:now})
    return {state:'search',wait:now-joined}
  })
}
export async function operateMatch(db:Firestore,uid:string,body:any,clock=Date.now){
  if(!validCode(body.id))throw new Error('Sala inválida.')
  const ref=roomRef(db,body.id)
  return db.runTransaction(async tx=>{
    const snap=await tx.get(ref);let m=snap.data() as CompetitionMatch|undefined
    if(!m||!m.participantIds.includes(uid))throw new Error('Não pertences a esta sala.')
    const now=clock(),p=m.players.find(p=>p.uid===uid)!
    if(m.state==='cancelled'||m.state==='finished'&&m.settled)return {match:matchView(m,uid,now)}
    const assignment=(m.kind==='ai'||ghostsEnabled()) ? (await tx.get(assignmentRef(db,m.id))).data() as GhostAssignment|undefined : undefined
    if(m.kind==='ai' && (!assignment || uid===assignment.ghost.identity.uid))throw new Error('Não pertences a esta sala.')
    if(m.kind==='ai' && assignment){
      const lease=await tx.get(liveRivalRef(db,assignment.ghost.identity.uid))
      if(lease.data()?.roomId!==m.id || (m.state!=='finished'&&now-p.heartbeat>45_000)){
        m.state='cancelled';m.reason='Ligação interrompida';m.settled=true
        tx.set(ref,m);return {match:matchView(m,uid,now)}
      }
    }
    p.heartbeat=now
    if(assignment)m=tickCompetitionGhostInPilot(m,assignment.ghost,assignment.seed,now)
    else advanceMatch(m,now)
    if(body.action==='surrender'&&['playing','reveal'].includes(m.state))finishMatch(m,'Desistência',m.players.find(x=>x.uid!==uid)!.uid)
    if(body.action==='surrender'&&m.state==='waiting')m.state='cancelled'
    if(body.action==='answer')answerMatch(m,uid,body.round,body.choice,now)
    advanceMatch(m,now)
    if(m.kind==='ai')await finishLiveRival(db,tx,m,now)
    else await settle(tx,db,m,now)
    tx.set(ref,assignment&&['finished','cancelled'].includes(m.state)?{...m,ghostEndedAt:now}:m)
    return {match:matchView(m,uid,now)}
  })
}
type DailyAttempt={answers:CompetitionAnswer[];createdAt:number;deadline:number;finished:boolean;reward:number}
export async function daily(db:Firestore,uid:string,body:any){
  const now=Date.now(),day=lisbonDay(now),week=weekFor(day)
  const ref=db.collection('competitionDays').doc(day),attempt=ref.collection('attempts').doc(uid)
  return db.runTransaction(async tx=>{
    const [dailyDoc,attemptDoc,user]=await Promise.all([tx.get(ref),tx.get(attempt),tx.get(userRef(db,uid))])
    if(!user.exists)throw new Error('Completa primeiro o teu perfil.')
    if(!attemptDoc.exists&&body.action!=='start')throw new Error('Começa primeiro o desafio diário.')
    const questions:CompetitionQuestion[]=dailyDoc.exists?dailyDoc.data()!.questions:selectQuestions(5)
    let a:DailyAttempt=attemptDoc.exists?attemptDoc.data() as DailyAttempt:{answers:[],createdAt:now,deadline:now+ROUND_MS,finished:false,reward:0}
    const expired=!a.finished&&now>=a.deadline
    if(expired){const elapsedRounds=Math.min(questions.length-a.answers.length,1+Math.floor((now-a.deadline)/ROUND_MS));for(let i=0;i<elapsedRounds;i++)a.answers.push({choice:-1,correct:false,elapsed:ROUND_MS});a.deadline+=elapsedRounds*ROUND_MS}
    if(!expired&&!a.finished&&body.action==='answer'&&body.index===a.answers.length&&Number.isInteger(body.choice)&&body.choice>=0&&body.choice<4){
      const q=questions[a.answers.length]
      if(q){a.answers.push({choice:body.choice,correct:q.correct===body.choice,elapsed:Math.max(0,now-(a.deadline-ROUND_MS))});a.deadline=now+ROUND_MS}
    }
    const finishedJustNow=!a.finished&&a.answers.length>=questions.length
    if(finishedJustNow){
      const journey=await tx.get(journeyRef(db,uid)),p=playerFrom(uid,user.data(),null,now)
      a.finished=true;const correct=a.answers.filter(x=>x.correct).length
      a.reward=correct*20
      credit(tx,db,uid,user,correct*60,a.reward,'daily_'+day,'Desafio Diário Nacional')
      saveVerifiedMastery(tx,db,uid,journey,a.answers.map((x,i)=>({questionId:questions[i].id,isCorrect:x.correct})))
      recordWeek(tx,db,week,p,correct*100)
    }
    if(!dailyDoc.exists)tx.create(ref,{day,questions})
    tx.set(attempt,a)
    const i=a.answers.length
    return {day,finished:a.finished,index:i,total:questions.length,deadline:a.deadline,serverNow:now,question:i<questions.length&&!a.finished?publicQuestion(questions[i]):null,score:a.finished?a.answers.filter(x=>x.correct).length:null,reward:a.finished?a.reward:0,results:a.finished?a.answers.map(x=>x.correct):null,review:a.finished?questions.map((q,i)=>({question:q.question,answer:q.options[q.correct],correct:a.answers[i]?.correct,explanation:q.explanation})):null}
  })
}
export async function competitionBoard(db:Firestore,uid?:string){
  const day=lisbonDay(),week=weekFor(day),previous=weekFor(day,-1)
  const [districts,old,league]=await Promise.all([weekRef(db,week).collection('districts').get(),weekRef(db,previous).collection('districts').get(),db.collection('competitionProfiles').orderBy('rating','desc').limit(ghostsEnabled()?50+GHOST_POOL_SIZE:50).get()])
  const standings=(docs:any[])=>PORTUGUESE_DISTRICTS.map(name=>({name,points:num(docs.find(d=>d.id===name)?.data()?.points),entries:num(docs.find(d=>d.id===name)?.data()?.entries)})).sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name,'pt'))
  const prev=standings(old.docs), winners=prev[0]?.points>0?prev.filter(d=>d.points===prev[0].points).map(d=>d.name):[]
  let players=league.docs.filter(d=>!ghostsEnabled()||d.data().ghostRetired!==true).slice(0,50).map(d=>({name:nameFrom(d.data(),d.id),uid:d.id,rating:num(d.data().rating,1000),district:districtFor(d.data().district),wins:num(d.data().wins),games:num(d.data().games)}))
  const names=new Map<string,number>();for(const p of players)names.set(p.name.toLowerCase(),(names.get(p.name.toLowerCase())||0)+1);players=players.map(p=>({...p,name:(names.get(p.name.toLowerCase())||0)>1?p.name+' · '+p.uid.slice(-6):p.name}))
  const rivalAvailability=ghostsEnabled()?{ automaticRivalsAvailable:await availableStagedGhosts(db) }:{}
  if(!uid)return {day,week,previous,territories:standings(districts.docs),winners,players,...rivalAvailability}
  const [me,progress,prior,receipt,history,groups]=await Promise.all([profileRef(db,uid).get(),weekRef(db,week).collection('players').doc(uid).get(),weekRef(db,previous).collection('players').doc(uid).get(),profileRef(db,uid).collection('weekRewards').doc(previous).get(),profileRef(db,uid).collection('history').orderBy('date','desc').limit(50).get(),db.collection('competitionMemberships').doc(uid).get()])
  return {day,week,previous,territories:standings(districts.docs),winners,players,me:{rating:num(me.data()?.rating,1000),wins:num(me.data()?.wins),games:num(me.data()?.games),points:num(progress.data()?.points),claim:prior.exists&&!receipt.exists,claimed:receipt.exists,banner:receipt.data()?.banner||null,banners:me.data()?.banners||[],royaleWins:num(me.data()?.royaleWins),royaleTrophies:Array.isArray(me.data()?.royaleTrophies)?me.data()!.royaleTrophies.slice(-100):[],claimCoins:prior.exists?(winners.includes(prior.data()?.district)?300:100):0},history:history.docs.map(d=>d.data()),groupIds:(groups.data()?.groups||[]) as string[]}
}
export async function claimWeek(db:Firestore,uid:string){
  const week=weekFor(lisbonDay(),-1)
  return db.runTransaction(async tx=>{
    const r=profileRef(db,uid).collection('weekRewards').doc(week)
    const [receipt,member,territories,user]=await Promise.all([tx.get(r),tx.get(weekRef(db,week).collection('players').doc(uid)),tx.get(weekRef(db,week).collection('districts')),tx.get(userRef(db,uid))])
    if(receipt.exists)return {coins:num(receipt.data()?.coins),already:true,banner:receipt.data()?.banner||null}
    if(!member.exists||!user.exists)throw new Error('Não existe participação na semana anterior.')
    const top=Math.max(0,...territories.docs.map(d=>num(d.data().points)))
    const district=member.data()?.district,won=top>0&&territories.docs.some(d=>d.id===district&&num(d.data().points)===top)
    const coins=won?300:100
    credit(tx,db,uid,user,0,coins,'week_'+week,'Guerra dos Distritos')
    tx.create(r,{week,coins,district,banner:won?'Estandarte vencedor · '+district:null})
    if(won)tx.set(profileRef(db,uid),{banners:FieldValue.arrayUnion({week,district,name:'Estandarte vencedor · '+district})},{merge:true})
    return {coins,already:false,banner:won?'Estandarte vencedor · '+district:null}
  })
}
export async function clubs(db:Firestore,uid:string,body:any){
  const membership=db.collection('competitionMemberships').doc(uid)
  return db.runTransaction(async tx=>{
    const [members,user]=await Promise.all([tx.get(membership),tx.get(userRef(db,uid))])
    if(!user.exists)throw new Error('Completa primeiro o teu perfil.')
    const ids:string[]=Array.isArray(members.data()?.groups)?members.data()!.groups:[]
    const action=body.action
    if(action==='create'){
      const name=String(body.name||'').trim().slice(0,40)
      if(name.length<3||ids.length>=10)throw new Error('Escolhe um nome (3–40 caracteres). Máximo de 10 grupos.')
      const id=code(),group={id,name,owner:uid,members:[{uid,name:nameFrom(user.data(),uid)}],createdAt:Date.now()}
      tx.create(db.collection('competitionClubs').doc(id),group);tx.set(membership,{groups:[...ids,id]})
      return {group}
    }
    const id=String(body.code||'').trim().toUpperCase()
    if(!validCode(id))throw new Error('Código inválido.')
    const ref=db.collection('competitionClubs').doc(id),snap=await tx.get(ref),group=snap.data()
    if(!group)throw new Error('Grupo não encontrado.')
    if(action==='join'){
      if(ids.includes(id))return {group}
      if(ids.length>=10||group.members.length>=30)throw new Error('O grupo ou a tua lista de grupos está cheio.')
      group.members.push({uid,name:nameFrom(user.data(),uid)})
      tx.set(ref,group);tx.set(membership,{groups:[...ids,id]});return {group}
    }
    if(!ids.includes(id)||!group.members.some((m:any)=>m.uid===uid))throw new Error('Este grupo é privado.')
    if(action==='leave'){
      group.members=group.members.filter((m:any)=>m.uid!==uid)
      if(group.owner===uid)group.owner=group.members[0]?.uid||null
      tx.set(ref,group);tx.set(membership,{groups:ids.filter(x=>x!==id)});return {left:true}
    }
    const week=weekFor(lisbonDay())
    const scores=await Promise.all(group.members.map(async(m:any)=>({uid:m.uid,name:m.name,points:num((await tx.get(weekRef(db,week).collection('players').doc(m.uid))).data()?.points),rating:num((await tx.get(profileRef(db,m.uid))).data()?.rating,1000)})))
    return {group:{...group,members:scores.sort((a,b)=>b.points-a.points||b.rating-a.rating)}}
  })
}

export async function friendship(db:Firestore,uid:string,body:any){
  const me=db.collection('competitionFriends').doc(uid), action=body.action
  return db.runTransaction(async tx=>{
    const [mine,user]=await Promise.all([tx.get(me),tx.get(userRef(db,uid))])
    if(!user.exists)throw new Error('Completa primeiro o teu perfil.')
    const personal=mine.data()||{},friends:Array<{uid:string;name:string}>=Array.isArray(personal.friends)?personal.friends:[]
    const ownCode=personal.code||code()
    if(action==='view'){
      if(!mine.exists){tx.create(me,{code:ownCode,friends:[]});tx.create(db.collection('competitionFriendCodes').doc(ownCode),{uid})}
      return {code:ownCode,friends}
    }
    if(action==='add'){
      const invite=String(body.code||'').trim().toUpperCase()
      if(!validCode(invite)||invite===ownCode)throw new Error('Código de amigo inválido.')
      const inviteDoc=await tx.get(db.collection('competitionFriendCodes').doc(invite))
      const otherUid=inviteDoc.data()?.uid
      if(typeof otherUid!=='string'||otherUid===uid)throw new Error('Código de amigo inválido.')
      const ref=db.collection('competitionFriends').doc(otherUid)
      const [other,otherUser]=await Promise.all([tx.get(ref),tx.get(userRef(db,otherUid))])
      if(!otherUser.exists||!other.exists)throw new Error('Código de amigo indisponível.')
      const list:Array<{uid:string;name:string}>=other.data()?.friends||[]
      if(friends.some(f=>f.uid===otherUid))return {code:ownCode,friends}
      if(friends.length>=50||list.length>=50)throw new Error('O grupo de amigos atingiu o limite de 50.')
      const next=[...friends,{uid:otherUid,name:nameFrom(otherUser.data(),otherUid)}]
      tx.set(me,{code:ownCode,friends:next});if(!mine.exists)tx.create(db.collection('competitionFriendCodes').doc(ownCode),{uid})
      tx.update(ref,{friends:[...list.filter(f=>f.uid!==uid),{uid,name:nameFrom(user.data(),uid)}]})
      return {code:ownCode,friends:next}
    }
    if(action==='remove'){
      const otherUid=String(body.uid||'')
      if(!friends.some(f=>f.uid===otherUid))return {code:ownCode,friends}
      const ref=db.collection('competitionFriends').doc(otherUid),other=await tx.get(ref)
      const next=friends.filter(f=>f.uid!==otherUid)
      tx.update(me,{friends:next})
      if(other.exists)tx.update(ref,{friends:(other.data()?.friends||[]).filter((f:any)=>f.uid!==uid)})
      return {code:ownCode,friends:next}
    }
    throw new Error('Ação inválida.')
  })
}
