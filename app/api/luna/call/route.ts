import { NextResponse } from 'next/server'
import { createHash, randomUUID } from 'node:crypto'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { playerCallName, callGreeting, callGoodbye, callAdvice, resolveCallAdvice, recordedCallReply, LUNA_AID_ID, LUNA_CALL_SECONDS, LUNA_INVENTORY, LUNA_MAX_TURNS, normalizeLunaQuestion, previewLunaQuestion, getCallContact, isCallAvailable, readCallStocks, readCallStock, callStockUpdate, isVenturaArchive, venturaGameReply, venturaArchiveForIntent, venturaArchiveForGameHint, quickCallIntent, VENTURA_ARCHIVE_GREETING, VENTURA_ARCHIVE_GOODBYE } from '@/lib/luna'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 40
import { gatewayToken, prepareCallExchange, liveResponse, classifyCallInput, validVoiceAudio, LIVE_CALL_SECONDS, LIVE_MAX_TURNS, type LiveMessage, type CallVoiceEngine } from '@/lib/luna-live'
// Voice and text calls use the live gateway; recorded hints are always recorded.
const aiEnabled = (req:Request) => Boolean(gatewayToken(req))
const savedVoiceEngine = (value:unknown):CallVoiceEngine => value==='premium'?'premium':value==='studio'?'studio':value==='neural'?'neural':'classic'
const fail = (message:string, status=400) => NextResponse.json({success:false,message},{status})
class CallError extends Error { constructor(message:string, public status=409){super(message)} }
const keyOf = (uid:string, mode:string, matchId:string) => createHash('sha256').update(JSON.stringify([uid,mode,matchId])).digest('hex')

export async function GET(req:Request) {
  const identity = await verifyPlayerSession(req)
  if (!identity) return fail('Inicia sessão para usar a Linha Nacional.',401)
  try {
    const snapshot = await getAdminFirestore().collection(LUNA_INVENTORY).doc(identity.uid).get()
    return NextResponse.json({stock:readCallStock(snapshot.data(),LUNA_AID_ID), stocks:readCallStocks(snapshot.data()), ai:aiEnabled(req)}, {headers:{'Cache-Control':'no-store'}})
  } catch { return fail('Não foi possível consultar os contactos.',503) }
}

export async function POST(req:Request) {
  const identity = await verifyPlayerSession(req)
  if (!identity) return fail('Inicia sessão para usar a Linha Nacional.',401)
  const uid=identity.uid
  try {
    if (Number(req.headers.get('content-length') || 0) > 400000) return fail('Mensagem demasiado longa.',413)
    const raw = await req.text()
    if (raw.length > 400000) return fail('Mensagem demasiado longa.',413)
    const body = JSON.parse(raw)
    const db = getAdminFirestore()
    const stockRef = db.collection(LUNA_INVENTORY).doc(uid)
    const userRef = db.collection('users').doc(uid)
    const token=gatewayToken(req)
    const budgetRef=db.collection('lunaDailyBudget').doc(new Date().toISOString().slice(0,10))
    // The only daily safety budget is service-wide and configurable; players'
    // purchased calls do not expire or have a personal daily usage limit.
    const configuredLimit=Number(process.env.LUNA_LIVE_DAILY_REQUESTS??1000)
    const maximum=Number.isFinite(configuredLimit)?Math.max(0,Math.min(100000,Math.floor(configuredLimit))):1000
    if (body.action === 'prepare-live') {
      const {mode,matchId,index,contactId}=body
      const contact=getCallContact(contactId)
      if(!contact||!['solo','duel'].includes(mode)||typeof matchId!=='string'||!/^[\w.:-]{1,150}$/.test(matchId)||!Number.isInteger(index)||index<0||index>100||!normalizeLunaQuestion(body.question))return fail('Partida inválida.')
      if(!isCallAvailable(contactId))return fail('Contacto em construção. Nenhuma chamada foi gasta.',409)
      if(!token)return fail('A voz IA está temporariamente indisponível. Nenhuma chamada foi gasta.',503)
      const callId=keyOf(uid,mode,matchId), nonce=randomUUID()
      const playerName=await db.runTransaction(async(tx:any)=>{
        const [stock,user,call,budget]=await Promise.all([tx.get(stockRef),tx.get(userRef),tx.get(db.collection('lunaCalls').doc(callId)),tx.get(budgetRef)])
        const data=stock.data(),now=Date.now(),used=Number(budget.data()?.liveRequests||0)
        if(!user.exists||call.exists||readCallStock(data,contactId)<=0)throw new CallError('Não tens uma chamada disponível nesta partida.')
        if(now-Number(data?.livePreparation?.createdAt||0)<10000)throw new CallError('Aguarda alguns segundos antes de voltar a ligar.',429)
        if(used>=maximum)throw new CallError('A linha de voz IA está temporariamente indisponível. A tua chamada continua no inventário. Tenta mais tarde ou escolhe a pista gravada.',503)
        const profile=user.data()
        const name=playerCallName(profile?.displayName,profile?.name,identity.name,profile?.nickname)
        tx.set(stockRef,{livePreparation:{nonce,callId,index,contactId,status:'preparing',playerName:name,createdAt:now,expiresAt:now+40000}},{merge:true})
        tx.set(budgetRef,{liveRequests:used+1},{merge:true})
        return name
      })
      const variant=parseInt(nonce.slice(0,8),16)
      const archive=isVenturaArchive(contactId)
      const greetingText=archive?VENTURA_ARCHIVE_GREETING:callGreeting(contact,playerName,variant), farewellText=archive?VENTURA_ARCHIVE_GOODBYE:callGoodbye(contact,playerName,variant)
      let greetingAudio:string|undefined, farewellAudio:string|undefined, voiceEngine:CallVoiceEngine='classic'
      try {if(!archive){const speech=await prepareCallExchange(token,contact,greetingText,farewellText);greetingAudio=speech.audio;farewellAudio=speech.farewellAudio;voiceEngine=speech.engine}}
      catch {return fail('A ligação à IA não está disponível neste momento. Nenhuma chamada foi gasta.',503)}
      await db.runTransaction(async(tx:any)=>{
        const prep=(await tx.get(stockRef)).data()?.livePreparation
        if(prep?.nonce!==nonce||prep.expiresAt<=Date.now())throw new CallError('A preparação expirou. Nenhuma chamada foi gasta.')
        tx.set(stockRef,{livePreparation:{...prep,status:'ready',voiceEngine,expiresAt:Date.now()+25000}},{merge:true})
      })
      return NextResponse.json({success:true,nonce,greetingText,greetingAudio,farewellText,farewellAudio})
    }
    if (body.action === 'start') {
      const mode=body.mode, matchId=body.matchId, index=body.index
      const contact=getCallContact(body.contactId ?? LUNA_AID_ID)
      if(!contact)return fail('Contacto desconhecido.')
      const contactId=contact.id
      if(!isCallAvailable(contactId))return fail('Contacto em construção. Nenhuma chamada foi gasta.',409)
      const live=body.live===true, duration=live?LIVE_CALL_SECONDS:LUNA_CALL_SECONDS, maxTurns=live?LIVE_MAX_TURNS:LUNA_MAX_TURNS
      if (!['solo','duel'].includes(mode) || typeof matchId !== 'string' || !/^[\w.:-]{1,150}$/.test(matchId) || !Number.isInteger(index) || index<0 || index>100) return fail('Partida inválida.')
      const callId=keyOf(uid,mode,matchId)
      const callRef=db.collection('lunaCalls').doc(callId)
      const result = await db.runTransaction(async (tx:any) => {
        const [call,stock,user] = await Promise.all([tx.get(callRef),tx.get(stockRef),tx.get(userRef)])
        const stockData=stock.data(), quantity=readCallStock(stockData,contactId), now=Date.now()
        if (!user.exists) throw new CallError('Perfil indisponível.',404)
        if (call.exists) {
          const old=call.data()
          if (old.status==='active' && old.index===index && old.expiresAt>now && (old.contactId ?? LUNA_AID_ID)===contactId && Boolean(old.live)===live) return {callId,contactId,expiresAt:old.expiresAt,stock:quantity,stocks:readCallStocks(stockData),ai:live,live,duration,maxTurns,question:previewLunaQuestion(old.question)}
          throw new CallError('Já utilizaste uma chamada nesta partida.')
        }
        if (!Number.isSafeInteger(quantity) || quantity<=0) throw new CallError('Não tens chamadas deste contacto. Visita a loja.')
        let question=normalizeLunaQuestion(body.question), duelRef:any=null, role:string|null=null, deadline=0
        if (mode==='duel') {
          duelRef=db.collection('duels').doc(matchId)
          const ds=await tx.get(duelRef), duel=ds.data()
          role=duel?.playerA?.uid===uid?'playerA':duel?.playerB?.uid===uid?'playerB':null
          const player=role ? duel[role] : null
          if (!role || !['playing','matched'].includes(duel?.status) || player.finished || player.currentQuestionIndex!==index || (typeof duel.roundIndex==='number' && player.answers?.some((a:any)=>a.questionIndex===index)) || !(player.questionDeadline>now)) throw new CallError('Esta pergunta já não está ativa.')
          deadline=player.questionDeadline
          question=normalizeLunaQuestion(duel.questions?.[index])
        }
        if (!question) throw new CallError('A pergunta não está disponível para a chamada.',400)
        const prep=stockData?.livePreparation
        if(live&&(!token||!prep||prep.status!=='ready'||prep.nonce!==body.nonce||prep.callId!==callId||prep.index!==index||prep.contactId!==contactId||prep.expiresAt<=now))throw new CallError('A ligação ainda não está pronta. Nenhuma chamada foi gasta.')
        const advice=callAdvice(question,contact,randomUUID())
        const expiresAt=now+duration*1000
        const remaining=quantity-1
        tx.set(stockRef,{userId:uid,...callStockUpdate(stockData,contactId,remaining),...(live?{livePreparation:{...prep,status:'consumed',playerName:''}}:{}),updatedAt:now},{merge:true})
        tx.set(userRef.collection('aid_inventory').doc(contactId),{userId:uid,aidId:contactId,quantity:remaining,updatedAt:now},{merge:true})
        tx.update(userRef,{[`inventory.${contactId}`]:remaining})
        tx.create(callRef,{uid,mode,matchId,index,question,advice,contactId,role,expiresAt,status:'active',turns:0,live,voiceEngine:live?savedVoiceEngine(prep?.voiceEngine):'classic',playerName:live?playerCallName(prep?.playerName):'',voicePipeline:'direct',history:[],createdAt:now})
        if (duelRef && role) tx.update(duelRef,{[`${role}.questionDeadline`]:deadline+duration*1000})
        return {callId,contactId,expiresAt,stock:remaining,stocks:{...readCallStocks(stockData),[contactId]:remaining},ai:live,live,duration,maxTurns,question:previewLunaQuestion(question)}
      })
      return NextResponse.json({success:true,...result})
    }
    const callId=body.callId
    if (typeof callId!=='string' || !/^[a-f0-9]{64}$/.test(callId)) return fail('Chamada inválida.')
    const callRef=db.collection('lunaCalls').doc(callId)
    if (body.action==='end') {
      await db.runTransaction(async(tx:any)=>{
        const snap=await tx.get(callRef), call=snap.data()
        if (!call || call.uid!==uid) throw new CallError('Chamada indisponível.',404)
        if (call.status!=='active') return
        const now=Date.now(), unused=Math.max(0,call.expiresAt-now)
        if (call.mode==='duel' && unused>0) {
          const ref=db.collection('duels').doc(call.matchId), d=(await tx.get(ref)).data(), player=d?.[call.role]
          if (player?.uid===uid && !player.finished && player.currentQuestionIndex===call.index && !(typeof d.roundIndex==='number' && player.answers?.some((a:any)=>a.questionIndex===call.index)) && typeof player.questionDeadline==='number') tx.update(ref,{[`${call.role}.questionDeadline`]:player.questionDeadline-unused})
        }
        tx.update(callRef,{status:'ended',endedAt:now,history:[],playerName:'',pendingTurn:null})
      })
      return NextResponse.json({success:true})
    }
    if(body.action==='live-turn'){
      const input=typeof body.text==='string'?body.text.trim().slice(0,500):'', recorded=validVoiceAudio(body.audio)?body.audio:undefined
      if(!input&&!recorded)return fail('Não ouvi a tua pergunta. Volta a falar.')
      if(!token)return fail('A IA está momentaneamente indisponível.',503)
      const nonce=randomUUID()
      const call=await db.runTransaction(async(tx:any)=>{
        const [snap,budget]=await Promise.all([tx.get(callRef),tx.get(budgetRef)])
        const c=snap.data(),now=Date.now(),used=Number(budget.data()?.liveRequests||0)
        if(!c||c.uid!==uid||!c.live||c.status!=='active'||c.expiresAt<=now)throw new CallError('A chamada terminou.')
        if(c.turns>=LIVE_MAX_TURNS||c.conversationFinished)throw new CallError('Já terminaste as intervenções.')
        if(c.pendingTurn&&now-c.pendingTurn.at<30000)throw new CallError('Aguarda pela resposta anterior.')
        if(used>=maximum)throw new CallError('A linha está ocupada. Tenta novamente mais tarde.',503)
        tx.set(budgetRef,{liveRequests:used+1},{merge:true})
        tx.update(callRef,{pendingTurn:{nonce,at:now}})
        return c
      })
      try{
        const contact=getCallContact(call.contactId)||getCallContact(LUNA_AID_ID)!
        const history:LiveMessage[]=Array.isArray(call.history)?call.history.slice(-6):[]
        const advice=resolveCallAdvice(call.question,contact,callId,call.advice)
        const classified=isVenturaArchive(contact.id)?
          await classifyCallInput(token,call.question,input,recorded,history.some(h=>h.role==='assistant'&&/opção [ABCD]/i.test(h.content)),call.voicePipeline==='separate'?'separate':'direct'):null
        const response=classified?{...classified,text:venturaGameReply(call.question,advice,classified.intent),audio:undefined,
          finished:classified.intent==='goodbye'||call.turns+1>=LIVE_MAX_TURNS}:
          await liveResponse(token,contact,call.question,history,input,recorded,savedVoiceEngine(call.voiceEngine),playerCallName(call.playerName),call.voicePipeline==='separate'?'separate':'direct',advice,call.turns)
        const turnsLeft=await db.runTransaction(async(tx:any)=>{
          const current=(await tx.get(callRef)).data()
          if(!current||current.pendingTurn?.nonce!==nonce||current.status!=='active'||current.expiresAt<=Date.now())throw new CallError('A chamada terminou.')
          tx.update(callRef,{turns:current.turns+1,pendingTurn:null,advice,conversationFinished:response.finished,voicePipeline:response.pipeline,history:[...history,{role:'user',content:response.heard},{role:'assistant',content:response.text}].slice(-6)})
          return LIVE_MAX_TURNS-current.turns-1
        })
        return NextResponse.json({success:true,heard:response.heard,text:response.text,audio:response.audio,mode:'ai',turnsLeft,finished:response.finished,archiveClip:classified?venturaArchiveForGameHint(classified.intent,advice,classified.heard):undefined})
      }catch(error){
        await db.runTransaction(async(tx:any)=>{const c=(await tx.get(callRef)).data();if(c?.pendingTurn?.nonce===nonce)tx.update(callRef,{pendingTurn:null})})
        if(error instanceof CallError)throw error
        if(recorded&&isVenturaArchive(call.contactId)&&error instanceof Error&&error.message==='No speech recognized'){
          return NextResponse.json({success:true,heard:'',text:'Não percebi o que disseste. Podes repetir?',mode:'ai',
            turnsLeft:LIVE_MAX_TURNS-call.turns,finished:false,archiveClip:venturaArchiveForIntent('offtopic')})
        }
        return fail('A IA não conseguiu responder. Podes voltar a falar; esta intervenção não foi gasta.',503)
      }
    }
    if(body.action!=='turn')return fail('Ação inválida.')
    // Explicit prerecorded mode: no speech recognition, generative replies or
    // hidden solution leakage; the spoken hint matches the stored game advice.
    const turnData=await db.runTransaction(async(tx:any)=>{
      const call=(await tx.get(callRef)).data()
      if(!call||call.uid!==uid||call.status!=='active'||call.expiresAt<=Date.now())throw new CallError('A chamada terminou.')
      if(call.live)throw new CallError('Usa a conversa em direto.')
      if(call.turns>=LUNA_MAX_TURNS)throw new CallError('Já recebeste as duas pistas. Boa sorte!')
      const contact=getCallContact(call.contactId)||getCallContact(LUNA_AID_ID)!
      const advice=resolveCallAdvice(call.question,contact,callId,call.advice)
      tx.update(callRef,{turns:call.turns+1,advice})
      const intent=quickCallIntent(typeof body.text==='string'?body.text.slice(0,500):'')||'help'
      return {...(isVenturaArchive(contact.id)?{text:venturaGameReply(call.question,advice,intent),archiveClip:venturaArchiveForGameHint(intent,advice,typeof body.text==='string'?body.text.slice(0,500):'')}:recordedCallReply(call.question,contact,advice)),turnsLeft:LUNA_MAX_TURNS-call.turns-1,finished:intent==='goodbye'||call.turns+1>=LUNA_MAX_TURNS}
    })
    return NextResponse.json({success:true,mode:'local',...turnData})
  }catch(error){
    if(error instanceof CallError)return fail(error.message,error.status)
    if(error instanceof SyntaxError)return fail('Pedido inválido.')
    return fail('A ligação está indisponível. Tenta novamente.',503)
  }
}
