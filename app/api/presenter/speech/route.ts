import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { NextResponse } from 'next/server'
import { QuestionRegistry } from '@/lib/question-system/registry'
import { EMERGENCY_FALLBACK_QUESTIONS } from '@/lib/emergency-questions'
import { cleanQuestionPrompt } from '@/src/lib/cleanPrompt'
import { PRESENTER_SPEECH_VERSION } from '@/lib/presenter'

export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=35
const version=PRESENTER_SPEECH_VERSION
const error=(status:number)=>NextResponse.json({error:'Não foi possível preparar a locução.'},{status,headers:{'Cache-Control':'no-store'}})
const canonical=(text:string)=>cleanQuestionPrompt(text).normalize('NFC')
const keyFor=(text:string,namespace=version)=>createHash('sha256').update(namespace+text).digest('hex')
let prompts:Map<string,string>|undefined

function promptBank() {
  if(prompts)return prompts
  const map=new Map<string,string>()
  for(const q of [...QuestionRegistry.getInstance().getAllQuestions(),...EMERGENCY_FALLBACK_QUESTIONS]){
    const text=canonical(q.question)
    if(text&&text.length<=700){map.set(keyFor(text),text);map.set(keyFor(text,'vasco-v2:'),text);map.set(keyFor(text,'vasco-v3:'),text)}
  }
  prompts=map
  return map
}

// This endpoint is deliberately not a generic text-to-speech API. It can only
// read an exact, public, approved question prompt. No player or answer data,
// external speech API, API key, Firestore session, or daily AI quota is needed.
type StudioAudio={wav:Buffer;engine:string}
const inFlight=new Map<string,Promise<StudioAudio>>()
const memory=new Map<string,StudioAudio>()
let cachedBytes=0
function synthesizePiper(text:string):Promise<Buffer>{
  return new Promise((resolve,reject)=>{
    const dir=join(process.cwd(),'presenter-runtime')
    const child=spawn(join(dir,'piper'),[
      '--model',join(dir,'voice.onnx'),'--config',join(dir,'voice-legacy.json'),
      '--espeak_data',join(dir,'espeak-ng-data'),'--length_scale','0.96',
      '--output_file','-','--quiet',
    ],{cwd:dir,env:{...process.env,LD_LIBRARY_PATH:dir,OMP_NUM_THREADS:'1'},stdio:['pipe','pipe','pipe']})
    const parts:Buffer[]=[];let size=0,stderr='',settled=false
    const finish=(reason?:Error,wav?:Buffer)=>{
      if(settled)return
      settled=true;clearTimeout(timer)
      if(reason)reject(reason);else resolve(wav!)
    }
    const timer=setTimeout(()=>{child.kill('SIGKILL');finish(new Error('speech timeout'))},8000)
    child.stdout.on('data',(data:Buffer)=>{size+=data.length;if(size>2000000){child.kill('SIGKILL');finish(new Error('speech size'))}else parts.push(data)})
    child.stderr.on('data',(data:Buffer)=>{if(stderr.length<500)stderr+=data.toString().slice(0,500)})
    child.on('error',finish)
    child.stdin.on('error',()=>{})
    child.on('close',code=>{
      const wav=Buffer.concat(parts)
      if(code!==0||wav.length<10000||wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,12)!=='WAVE')return finish(new Error('speech engine '+code+' '+stderr))
      finish(undefined,wav)
    })
    child.stdin.end(text.replace(/[\r\n]+/g,' ')+'\n','utf8')
  })
}
async function synthesizeNeural(text:string):Promise<Buffer>{
  return new Promise((resolve,reject)=>{
    const dir=join(process.cwd(),'presenter-runtime','neural')
    const child=spawn(process.execPath,[join(dir,'runner.mjs')],{cwd:dir,env:{...process.env,OMP_NUM_THREADS:'1'},stdio:['pipe','pipe','pipe']})
    const parts:Buffer[]=[];let size=0,settled=false,stderr=''
    const finish=(reason?:Error,wav?:Buffer)=>{if(settled)return;settled=true;clearTimeout(timer);reason?reject(reason):resolve(wav!)}
    const timer=setTimeout(()=>{child.kill('SIGKILL');finish(new Error('neural speech timeout'))},Math.min(24000,Math.max(12000,9000+text.length*38)))
    child.stdout.on('data',(data:Buffer)=>{size+=data.length;if(size>2000000){child.kill('SIGKILL');finish(new Error('speech size'))}else parts.push(data)})
    child.stderr.on('data',(data:Buffer)=>{if(stderr.length<500)stderr+=data.toString().slice(0,500)})
    child.on('error',finish);child.stdin.on('error',()=>{})
    child.on('close',code=>{
      const wav=Buffer.concat(parts)
      if(code!==0||wav.length<10000||wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,12)!=='WAVE')return finish(new Error('neural speech engine '+code+' '+stderr))
      finish(undefined,wav)
    })
    child.stdin.end(text.replace(/[\r\n]+/g,' ')+'\n','utf8')
  })
}
async function synthesize(text:string):Promise<StudioAudio>{
  try{return {wav:await synthesizeNeural(text),engine:'neural-m02'}}
  catch(e){console.warn('[presenter] neural fallback',e instanceof Error?e.message:'unknown');return {wav:await synthesizePiper(text),engine:'piper-fallback'}}
}
async function audioFor(key:string,text:string){
  const cached=memory.get(key);if(cached)return cached
  const existing=inFlight.get(key);if(existing)return existing
  if(inFlight.size>=3)throw new Error('speech busy')
  const work=synthesize(text).then(audio=>{
    const {wav}=audio
    while(cachedBytes+wav.length>12_000_000&&memory.size){
      const oldest=memory.keys().next().value!;cachedBytes-=memory.get(oldest)!.wav.length;memory.delete(oldest)
    }
    if(audio.engine==='neural-m02'){memory.set(key,audio);cachedBytes+=wav.length}
    return audio
  }).finally(()=>inFlight.delete(key))
  inFlight.set(key,work)
  return work
}
async function reply(key:string){
  const text=promptBank().get(key)
  if(!text)return error(404)
  try {
    const {wav,engine}=await audioFor(keyFor(text),text)
    return new Response(new Uint8Array(wav),{headers:{
      'Content-Type':'audio/wav','Content-Length':String(wav.length),
      'Cache-Control':engine==='neural-m02'?'public, max-age=31536000, s-maxage=31536000, immutable':'no-store',
      'X-Presenter-Voice':engine,
      'X-Content-Type-Options':'nosniff',
    }})
  }catch(e){console.error('[presenter] synthesis failed',e instanceof Error?e.message:'unknown');return error(503)}
}
export async function GET(request:Request){
  const url=new URL(request.url),key=url.searchParams.get('key')
  if(!key||!(/^[a-f0-9]{64}$/).test(key)||url.search!=='?key='+key)return error(400)
  return reply(key)
}
// Compatibility with an Android WebView still running the previous JS bundle.
export async function POST(request:Request){
  if(Number(request.headers.get('content-length')||0)>4096)return error(413)
  try{
    const raw=await request.text();if(raw.length>4096)return error(413)
    const {prompt}=JSON.parse(raw)
    if(typeof prompt!=='string'||prompt.length>700||!prompt.trim())return error(400)
    return reply(keyFor(canonical(prompt)))
  }catch{return error(400)}
}
