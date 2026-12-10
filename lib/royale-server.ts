import { randomBytes, randomInt } from 'node:crypto'
import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore'
import { selectFreshQuestions } from '@/lib/question-system/fresh-selection'
import { QuestionRegistry } from '@/lib/question-system/registry'
import { districtFor, type CompetitionQuestion } from '@/lib/competition-core'
import { activePlayers, advanceRoyale, answerRoyale, correctCount, isTerminal, readyToAdvance, royaleView, weeklySchedule, MIN_PLAYERS, type RoyaleMode, type RoyaleRoom } from '@/lib/royale-core'

// All state is under an existing explicitly server-only Firestore rule.
const root=(db:Firestore)=>db.collection('competitionDays').doc('royale-v1')
const roomRef=(db:Firestore,id:string)=>root(db).collection('rooms').doc(id)
const ticketRef=(db:Firestore,uid:string)=>root(db).collection('tickets').doc(uid)
const slotRef=(db:Firestore,mode:RoyaleMode)=>root(db).collection('slots').doc(mode)
const validRoomId=(s:unknown):s is string=>typeof s==='string'&&/^(?:royale_[a-f0-9]{24}|weekly_\d{4}-\d{2}-\d{2})$/.test(s)
const validMode=(v:unknown):v is RoyaleMode=>v==='20'||v==='50'||v==='weekly'
function questions(seen:ReadonlySet<string>=new Set()):CompetitionQuestion[]{
  const pool=QuestionRegistry.getInstance().getJogarTudo().filter(q=>Array.isArray(q.options)&&q.options.length===4&&q.options.every(o=>typeof o==='string'&&o.trim())&&new Set(q.options).size===4&&Number.isInteger(q.correctAnswer)&&q.correctAnswer>=0&&q.correctAnswer<=3&&q.category!=='desafio-visual'&&!q.image)
  const result:CompetitionQuestion[]=[], ids=new Set<string>()
  for(const q of selectFreshQuestions(pool,8,seen,true)){
    const opts=q.options.map((text,i)=>({text,i}))
    for(let i=opts.length-1;i>0;i--){const j=randomInt(i+1);[opts[i],opts[j]]=[opts[j],opts[i]]}
    result.push({id:String(q.id),question:q.question,category:q.category,options:opts.map(o=>o.text),correct:opts.findIndex(o=>o.i===q.correctAnswer),explanation:String(q.explanation||'Resposta correta: '+q.options[q.correctAnswer])})
  }
  if(result.length!==8)throw new Error('Banco de perguntas temporariamente indisponível.')
  return result
}
function newRoom(id:string,mode:RoyaleMode,now:number,startAt:number):RoyaleRoom{
  return {id,mode,capacity:mode==='20'?20:50,state:'waiting',createdAt:now,startAt,expiresAt:mode==='weekly'?startAt:now+5*60_000,deadline:0,roundStartedAt:0,round:0,players:[],questions:questions(),winner:null,initialCount:0,rewarded:false,reason:null}
}
function reserveStarted(tx:Transaction,db:Firestore,r:RoyaleRoom,previousState:string){
  if(previousState==="waiting"&&r.state==="playing")for(const p of r.players)tx.update(db.collection("users").doc(p.uid),{answeredQuestionIds:FieldValue.arrayUnion(...r.questions.map(q=>q.id))})
}
function progress(r:RoyaleRoom,now:number){
  if(r.state==='waiting'&&now>r.expiresAt+60_000){r.state='cancelled';r.reason='A sala expirou sem iniciar.';return true}
  return advanceRoyale(r,now)
}
function award(tx:Transaction,db:Firestore,r:RoyaleRoom,now:number){
  if(r.state!=='finished'||r.rewarded||!r.winner||r.initialCount<MIN_PLAYERS)return
  const winner=r.players.find(p=>p.uid===r.winner)
  // At least four genuinely answered and the champion must have a correct answer.
  if(!winner||correctCount(winner)===0||r.players.filter(p=>p.answers.some(a=>a.choice>=0)).length<MIN_PLAYERS)return
  tx.set(db.collection('competitionProfiles').doc(winner.uid),{
    uid:winner.uid,name:winner.name,district:winner.district,
    royaleWins:FieldValue.increment(1),
    royaleTrophies:FieldValue.arrayUnion({id:r.id,mode:r.mode,date:now,name:r.mode==='weekly'?'Campeão do Grande Desafio Nacional':'Campeão Battle Royale '+r.capacity}),
  },{merge:true})
  r.rewarded=true
}
const response=(r:RoyaleRoom|null,uid:string,now:number)=>({room:r?royaleView(r,uid,now):null,schedule:weeklySchedule(now),serverNow:now})
export async function royale(db:Firestore,uid:string,body:Record<string,unknown>){
  const action=body.action,mode=body.mode
  const mine=ticketRef(db,uid)
  if(!['status','join','answer','leave'].includes(String(action)))throw new Error('Ação inválida.')
  if(action==='join'&&!validMode(mode))throw new Error('Modo inválido.')
  if(action==='status'){
    // Most polls are read-only; only state transitions take a transaction.
    const ticket=await mine.get(),id=ticket.data()?.room
    if(!validRoomId(id))return response(null,uid,Date.now())
    const snap=await roomRef(db,id).get(),r=snap.data() as RoyaleRoom|undefined,now=Date.now()
    if(!r||!r.players.some(p=>p.uid===uid))return response(null,uid,now)
    if(!readyToAdvance(r,now))return response(r,uid,now)
  }
  return db.runTransaction(async tx=>{
    const now=Date.now(),ticket=await tx.get(mine),oldId=ticket.data()?.room
    const oldRef=validRoomId(oldId)?roomRef(db,oldId):null
    const oldSnap=oldRef?await tx.get(oldRef):null
    const old=oldSnap?.data() as RoyaleRoom|undefined
    const own=old?.players.find(p=>p.uid===uid)
    if(action!=='join'){
      if(!old||!own||!oldRef){if(action==='leave')tx.delete(mine);return response(null,uid,now)}
      if(action==='leave'){
        if(old.state==='waiting'){
          old.players=old.players.filter(p=>p.uid!==uid)
          if(!old.players.length){old.state='cancelled';old.reason='Sala encerrada.'}
        }else if(!isTerminal(old)&&own.status==='active')own.status='left'
        progress(old,now);award(tx,db,old,now)
        tx.set(oldRef,old);tx.delete(mine)
        return response(null,uid,now)
      }
      const previousState=old.state
      let changed=progress(old,now)
      if(action==='answer'){
        if(body.room!==old.id)throw new Error('Sala inválida.')
        if(answerRoyale(old,uid,body.round,body.choice,now)){changed=true;progress(old,now)}
      }
      if(changed){reserveStarted(tx,db,old,previousState);award(tx,db,old,now);tx.set(oldRef,old)}
      return response(old,uid,now)
    }
    if(!validMode(mode))throw new Error('Modo inválido.')
    if(old&&own&&!isTerminal(old)&&own.status==='active'){
      if(progress(old,now)){award(tx,db,old,now);tx.set(oldRef!,old)}
      return response(old,uid,now)
    }
    const user=await tx.get(db.collection('users').doc(uid))
    if(!user.exists)throw new Error('Completa primeiro o teu perfil.')
    const schedule=weeklySchedule(now)
    if(mode==='weekly'&&(now<schedule.opensAt||now>=schedule.startAt))throw new Error('A inscrição abre aos domingos às 19:50 (Portugal continental).')
    const slot=mode==='weekly'?null:await tx.get(slotRef(db,mode))
    const slotId=mode==='weekly'?schedule.id:slot?.data()?.room
    const candidateRef=validRoomId(slotId)?roomRef(db,slotId):null
    const candidateSnap=candidateRef?(candidateRef.path===oldRef?.path?oldSnap:await tx.get(candidateRef)):null
    let r=candidateSnap?.data() as RoyaleRoom|undefined
    if(r&&r.mode!==mode)throw new Error('Sala inválida.')
    const canJoin=!!r&&r.state==='waiting'&&r.players.length<r.capacity&&now<r.expiresAt&&!(mode!=='weekly'&&now>=r.startAt&&r.players.length>=MIN_PLAYERS)
    if(!canJoin){
      if(mode==='weekly'&&r)throw new Error('A sala do Grande Desafio está cheia ou indisponível.')
      const id=mode==='weekly'?schedule.id:'royale_'+randomBytes(12).toString('hex')
      r=newRoom(id,mode,now,mode==='weekly'?schedule.startAt:now+120_000)
    }
    const room=r!
    if(!room.players.some(p=>p.uid===uid)){
      const participantIds=[...room.players.map(p=>p.uid),uid]
      const snapshots=await Promise.all(participantIds.map(id=>id===uid?Promise.resolve(user):tx.get(db.collection("users").doc(id))))
      const seen=new Set<string>(snapshots.flatMap(s=>Array.isArray(s.data()?.answeredQuestionIds)?s.data()!.answeredQuestionIds.map(String):[]))
      room.questions=questions(seen)
      // Room is still waiting; same question set is selected for all players.

      const d=user.data()!
      room.players.push({uid,name:String(d.username||d.displayName||'Jogador').trim().slice(0,50)||'Jogador',district:districtFor(d.district||d.representedDistrict),seed:randomInt(2147483647),status:'active',answers:[]})
    }
    const previousState=room.state
    progress(room,now)
    reserveStarted(tx,db,room,previousState)
    tx.set(roomRef(db,room.id),room)
    tx.set(mine,{room:room.id,updatedAt:now})
    if(mode!=='weekly')tx.set(slotRef(db,mode),{room:room.id})
    return response(room,uid,now)
  })
}
