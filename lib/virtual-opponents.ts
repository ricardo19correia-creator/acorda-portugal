import { createHash, randomUUID } from 'node:crypto'
import type { Firestore, Transaction } from 'firebase-admin/firestore'
import type { DuelDocument, DuelPlayerData, DuelQuestion } from '@/lib/duel'
import { resolveDuelAnswer } from '@/lib/duel-answer-transition'
import { QUESTION_TIME_MS } from '@/config/quiz'

export const VIRTUAL_WAIT_MS = 15_000
export const VIRTUAL_DISTRICTS = ['Aveiro','Beja','Braga','Bragança','Castelo Branco','Coimbra','Évora','Faro','Guarda','Leiria','Lisboa','Portalegre','Porto','Santarém','Setúbal','Viana do Castelo','Vila Real','Viseu','Açores','Madeira'] as const
const aliases = ['Farol da Ria','Guardião do Alentejo','Minho em Jogo','Lobo de Trás-os-Montes','Estrela da Beira','Mestre do Mondego','Templário de Évora','Sol Algarvio','Sentinela da Serra','Pinhal Real','Tejo Mestre','Rota do Alto Alentejo','Dragão do Douro','Ribatejo em Jogo','Sado Azul','Navegante do Lima','Rota do Marão','Viriato da Beira','Vulcão Atlântico','Laurissilva']
export interface VirtualProfile {
  id: string; name: string; district: string; avatar: string; accuracy: number
  active: boolean; matches: number; answers: number; correct: number; xp: number; lastPlayedAt: number
}
export interface VirtualRoster { enabled: boolean; profiles: VirtualProfile[] }
type VirtualMatch = { humanUid: string; profile: VirtualProfile; seed: string; answeredRounds: number[] }
export const rosterRef = (db: Firestore) => db.collection('botPlayers').doc('roster-v2')
const matchRef = (db: Firestore, id: string) => db.collection('botPlayers').doc('match_'+id)
export function initialRoster(): VirtualRoster {
  return { enabled: true, profiles: VIRTUAL_DISTRICTS.map((district,i) => ({
    id: 'virtual_'+String(i+1).padStart(2,'0'), name: aliases[i], district,
    avatar: '/images/avatars/avatar_'+String(i+1).padStart(2,'0')+'.png',
    accuracy: [52,46,68,76,58,87,74,57,49,66,91,55,80,61,72,65,84,59,48,69][i],
    active: true, matches: 0, answers: 0, correct: 0, xp: 0, lastPlayedAt: 0
  })) }
}
function rosterData(snap: {exists: boolean; data(): unknown}): VirtualRoster {
  if (!snap.exists) return initialRoster()
  const data = snap.data() as VirtualRoster | undefined
  if (!data || !Array.isArray(data.profiles) || typeof data.enabled !== 'boolean') throw new Error('Configuração virtual inválida.')
  return data
}
export async function readVirtualRoster(db: Firestore): Promise<VirtualRoster> {
  const ref = rosterRef(db)
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref)
    const roster = rosterData(snap)
    if (!snap.exists) tx.set(ref, roster)
    return roster
  })
}
function checkedProfile(input: Record<string, unknown>, previous?: VirtualProfile): VirtualProfile {
  const name = typeof input.name === 'string' ? input.name.trim() : previous?.name || ''
  const district = typeof input.district === 'string' ? input.district : previous?.district || ''
  const avatar = typeof input.avatar === 'string' ? input.avatar : previous?.avatar || '/images/avatars/avatar_01.png'
  const accuracy = typeof input.accuracy === 'number' ? input.accuracy : previous?.accuracy ?? 60
  if (name.length < 2 || name.length > 40 || !VIRTUAL_DISTRICTS.some(d => d === district) ||
      !/^\/images\/avatars\/avatar_(0[1-9]|[12][0-9]|3[0-6])\.png$/.test(avatar) ||
      !Number.isInteger(accuracy) || accuracy < 10 || accuracy > 95) throw new Error('Perfil virtual inválido.')
  return {
    id: previous?.id || 'virtual_'+randomUUID(), name, district, avatar, accuracy,
    active: typeof input.active === 'boolean' ? input.active : previous?.active ?? true,
    matches: previous?.matches ?? 0, answers: previous?.answers ?? 0, correct: previous?.correct ?? 0,
    xp: previous?.xp ?? 0, lastPlayedAt: previous?.lastPlayedAt ?? 0
  }
}
export async function changeVirtualRoster(db: Firestore, input: Record<string, unknown>): Promise<VirtualRoster> {
  const ref=rosterRef(db)
  return db.runTransaction(async tx => {
    const snap=await tx.get(ref), roster=rosterData(snap)
    const action=input.action
    if (action === 'toggle' && typeof input.enabled === 'boolean') roster.enabled=input.enabled
    else if (action === 'add') {
      if (roster.profiles.length >= 100) throw new Error('Limite de 100 perfis virtuais.')
      roster.profiles.push(checkedProfile(input))
    } else if (action === 'update' || action === 'remove') {
      const i=roster.profiles.findIndex(p=>p.id===input.id)
      if(i<0) throw new Error('Perfil virtual não encontrado.')
      if(action==='remove') roster.profiles.splice(i,1)
      else roster.profiles[i]=checkedProfile(input,roster.profiles[i])
    } else throw new Error('Ação inválida.')
    tx.set(ref,roster)
    return roster
  })
}
function sample(seed:string, round:number, salt:string) {
  return createHash('sha256').update(seed+':'+round+':'+salt).digest().readUInt32BE(0)/0x100000000
}
export function virtualDecision(seed:string, round:number, accuracy:number, question:DuelQuestion) {
  const delay=3500+Math.floor(sample(seed,round,'delay')*6500)
  const wrong=question.options.filter(o=>o.key!==question.correct)
  const choice=sample(seed,round,'accuracy') < accuracy/100 || !wrong.length
    ? question.correct : wrong[Math.floor(sample(seed,round,'choice')*wrong.length)].key
  return {delay,choice}
}
function validRoomId(id:unknown): id is string {
  return typeof id==='string' && /^duel_[a-zA-Z0-9-]{8,100}$/.test(id)
}
/** The existing free mode is explicitly non-ranked. Virtual opponents never enter users,
 * publicProfiles, presence, competitive queues, or the real rewards ledger. */
export async function attachVirtualOpponent(db: Firestore, uid:string, id:unknown) {
  if(!validRoomId(id)) throw new Error('Sala inválida.')
  const ref=db.collection('duels').doc(id), settings=rosterRef(db), marker=matchRef(db,id)
  const now=Date.now(), seed=randomUUID()
  return db.runTransaction(async tx=>{
    const roomSnap=await tx.get(ref)
    if(!roomSnap.exists) return {matched:false}
    const room=roomSnap.data() as DuelDocument
    if(room.playerA?.uid!==uid || room.matchmakingOpen!==true) return {matched:false}
    if(room.status==='matched' && room.playerB) return {matched:true,opponent:room.playerB}
    if(room.status!=='waiting' || room.playerB || now-room.createdAt<VIRTUAL_WAIT_MS ||
       now-room.createdAt>90_000 || now-Number(room.lastHeartbeat||0)>20_000 ||
       !Array.isArray(room.questions) || room.questions.length!==10) return {matched:false}
    const rosterSnap=await tx.get(settings), roster=rosterData(rosterSnap)
    if(!roster.enabled) return {matched:false}
    const eligible=roster.profiles.filter(p=>p.active)
    if(!eligible.length) return {matched:false}
    // Check the human waiting rooms inside the same transaction. The usual client
    // matchmaking has priority; a human can still claim the room before this commits.
    const waiting=await tx.get(db.collection('duels').where('status','==','waiting'))
    const humanWaiting=waiting.docs.some(d=>{
      const other=d.data() as DuelDocument
      return d.id!==id && other.playerA?.uid && other.playerA.uid!==uid && !other.playerB &&
        (now-Number(other.lastHeartbeat||0)<20_000 || now-Number(other.createdAt||0)<45_000)
    })
    if(humanWaiting) return {matched:false}
    const picked=[...eligible].sort((a,b)=>a.lastPlayedAt-b.lastPlayedAt || a.id.localeCompare(b.id))[0]
    const profile={...picked}
    const start=now+3500, deadline=start+QUESTION_TIME_MS
    const bot:DuelPlayerData={
      uid:profile.id, displayName:profile.name, district:profile.district, photoURL:profile.avatar,
      avatar:profile.avatar, avatarUrl:profile.avatar, level:1+Math.floor(profile.xp/500),
      score:0,correctCount:0,currentQuestionIndex:0,answers:[],finished:false,finishedAt:null,
      questionStartedAt:start,questionDeadline:deadline,playerType:'virtual',isNpc:true,xp:profile.xp
    }
    const session:VirtualMatch={humanUid:uid,profile,seed,answeredRounds:[]}
    tx.set(marker,session)
    tx.update(ref,{status:'matched',roundIndex:0,playerB:bot,playerUids:[uid,bot.uid],startedAt:start,
      'playerA.questionStartedAt':start,'playerA.questionDeadline':deadline})
    picked.matches+=1; picked.lastPlayedAt=now
    tx.set(settings,roster)
    return {matched:true,opponent:bot}
  })
}
/** No external AI calls or background jobs; each active client's existing heartbeat
 * requests at most one deterministic answer for the current shared round. */
export async function tickVirtualOpponent(db: Firestore, uid:string, id:unknown) {
  if(!validRoomId(id)) throw new Error('Sala inválida.')
  const ref=db.collection('duels').doc(id), marker=matchRef(db,id), settings=rosterRef(db)
  return db.runTransaction(async tx=>{
    const sessionSnap=await tx.get(marker), roomSnap=await tx.get(ref)
    if(!sessionSnap.exists || !roomSnap.exists) return {ok:false}
    const session=sessionSnap.data() as VirtualMatch, room=roomSnap.data() as DuelDocument
    if(session.humanUid!==uid || room.playerA?.uid!==uid || room.playerB?.uid!==session.profile.id ||
       room.playerB?.isNpc!==true) return {ok:false}
    if(room.status!=='playing' && room.status!=='matched') return {ok:true,finished:true}
    const round=room.roundIndex, bot=room.playerB
    if(typeof round!=='number' || !Number.isInteger(round) || round<0 || round>=room.questions.length ||
       session.answeredRounds.includes(round) || bot.answers.some(a=>a.questionIndex===round)) return {ok:true}
    const q=room.questions[round], start=Number(bot.questionStartedAt||0), now=Date.now()
    const {delay,choice}=virtualDecision(session.seed,round,session.profile.accuracy,q)
    if(!start || now<start+delay) return {ok:true}
    const rosterSnap=await tx.get(settings)
    const {updates,result}=resolveDuelAnswer(room,bot.uid,round,choice,Math.min(QUESTION_TIME_MS,delay)/1000,now,QUESTION_TIME_MS)
    if(!updates) return {ok:true}
    tx.update(ref,updates)
    tx.update(marker,{answeredRounds:[...session.answeredRounds,round]})
    if(rosterSnap.exists){
      const roster=rosterData(rosterSnap), p=roster.profiles.find(p=>p.id===bot.uid)
      if(p){p.answers+=1; if(result.isCorrect){p.correct+=1;p.xp+=10} p.lastPlayedAt=now;tx.set(settings,roster)}
    }
    return {ok:true,finished:result.isDuelFinished}
  })
}
