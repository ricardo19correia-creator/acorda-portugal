import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { verifyPlayerSession } from '@/lib/exclusive-session'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { QuestionRegistry } from '@/lib/question-system/registry'
import { EMERGENCY_FALLBACK_QUESTIONS } from '@/lib/emergency-questions'
import { cleanQuestionPrompt } from '@/src/lib/cleanPrompt'
import { gatewayToken, presenterSpeech } from '@/lib/luna-live'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=15
const error=(status:number)=>NextResponse.json({error:'Locução indisponível.'},{status})
const reply=(audio:string)=>new Response(new Uint8Array(Buffer.from(audio,'base64')),{headers:{'Content-Type':'audio/wav','Cache-Control':'private, max-age=86400','X-Content-Type-Options':'nosniff'}})
export async function POST(request:Request) {
  // Only the exact public bank prompt; never arbitrary text or answers.
  if(Number(request.headers.get('content-length')||0)>4096)return error(413)
  try {
    const raw=await request.text();if(raw.length>4096)return error(413)
    const {questionId,prompt}=JSON.parse(raw)
    if(typeof questionId!=='string'||questionId.length>180||typeof prompt!=='string'||prompt.length>480||!prompt.trim())return error(400)
    const identity=await verifyPlayerSession(request);if(!identity)return error(401)
    const q=QuestionRegistry.getInstance().getQuestionById(questionId)||EMERGENCY_FALLBACK_QUESTIONS.find(q=>q.id===questionId)
    if(!q||cleanQuestionPrompt(q.question)!==cleanQuestionPrompt(prompt))return error(404)
    const text=cleanQuestionPrompt(q.question),db=getAdminFirestore()
    const cache=db.collection('presenterSpeechCache').doc(createHash('sha256').update('vasco-v1:'+text).digest('hex'))
    const cached=await cache.get(),value=cached.data()?.audio
    if(typeof value==='string'&&value.length>100&&value.length<950000)return reply(value)
    const token=gatewayToken(request);if(!token)return error(503)
    // Bounded fallback only, no duplicate generation by two duelists.
    const configured=Number(process.env.PRESENTER_DAILY_GENERATIONS??80)
    const max=Number.isFinite(configured)?Math.max(0,Math.min(500,Math.floor(configured))):80
    const day=new Date().toISOString().slice(0,10),global=db.collection('presenterSpeechBudget').doc(day)
    const player=db.collection('presenterSpeechBudget').doc(day+'_'+createHash('sha256').update(identity.uid).digest('hex'))
    const reserved=await db.runTransaction(async(tx:any)=>{
      const [c,g,p]=await Promise.all([tx.get(cache),tx.get(global),tx.get(player)])
      const current=c.data(),used=Number(g.data()?.count||0),mine=Number(p.data()?.count||0)
      if(typeof current?.audio==='string')return {audio:current.audio}
      if((current?.pendingUntil||0)>Date.now())return {pending:true}
      if(used>=max||mine>=15)return null
      tx.set(global,{count:used+1},{merge:true});tx.set(player,{count:mine+1},{merge:true})
      tx.set(cache,{pendingUntil:Date.now()+15000},{merge:true});return {audio:null}
    })
    if(!reserved)return error(429)
    if(reserved.audio)return reply(reserved.audio)
    if(reserved.pending)return new Response(null,{status:202,headers:{'Retry-After':'2'}})
    const audio=await presenterSpeech(token,text)
    if(audio.length>900000)return error(503)
    await cache.set({audio,pendingUntil:0,version:1})
    return reply(audio)
  } catch{return error(503)}
}
