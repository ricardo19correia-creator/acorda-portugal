/** Original Vasco voice using tiny-voca PT-PT 2.1 / M02 (Apache-2.0).
 * Model, phonemizer and pronunciation tables: joseruimemory/tiny-voca-pt-pt;
 * adaptation of the upstream 2.1 browser inference worker to a server-side Node
 * process. Pronunciation tables derived from Natura are MPL 1.1.
 * ONNX Runtime: Microsoft, MIT. All inputs are server-validated quiz text. */
import * as ort from './ort.node.min.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const PronunciaPT=require('./pronuncia.cjs'),SubidaPT=require('./subida.cjs')
const asset=name=>readFileSync(new URL('./assets/'+name,import.meta.url),'utf8')
const config=JSON.parse(asset('config.json'))
if(JSON.stringify(config.symbols)!==JSON.stringify(PronunciaPT.SIMBOLOS))throw Error('voice symbol mismatch')
PronunciaPT.definirAbertas(asset('abertas.txt'))
PronunciaPT.definirTabelas({pronunciadas:asset('pronunciadas.txt'),brpt:asset('br-pt.tsv'),trema:asset('trema.tsv'),ao90:asset('ao90.tsv'),acentos:asset('ao90-acentos.tsv')})
ort.env.wasm.numThreads=1
ort.env.logLevel='error'
ort.env.wasm.wasmPaths=fileURLToPath(new URL('./',import.meta.url))
const session=await ort.InferenceSession.create(new Uint8Array(readFileSync(new URL('./model.onnx',import.meta.url))),{executionProviders:['wasm'],graphOptimizationLevel:'all'})
const profiles=JSON.parse(readFileSync(new URL('./call-voice-profiles.json',import.meta.url),'utf8'))
const vasco={voice:1,speed:1.04,pitch:.10,range:1.13,pause:.14,host:true}
function voiceProfile(id){if(!id||id==='vasco')return vasco;const p=profiles[id];if(!p)throw Error('unknown voice profile');return p}
const ABREVIATURAS=/(?:(?<![\p{L}])(?:sr|sra|dr|dra|prof|profa|eng|arq|exmo|etc|pág|vol|av|n\.º|cf|ex)|(?<![\p{L}])\p{Lu})\.$/iu
function sentences(text){
  const parts=[];let current=''
  for(const piece of text.replace(/\s+/g,' ').trim().split(/(?<=[.!?…]["')\]»]?)\s+(?=["'(\[«]?[\p{Lu}\p{N}])/u)){
    current=current?current+' '+piece:piece
    if(!ABREVIATURAS.test(current)){parts.push(current);current=''}
  }
  if(current)parts.push(current)
  return parts.filter(p=>/[\p{L}\p{N}]/u.test(p)).map(p=>/[.!?…;:]["'»)]*$/.test(p)?p:p+'.')
}
function fit(sentence){
  const result=PronunciaPT.fichas(sentence)
  if(!result)return []
  if(result.ids.length<=config.max_tokens-12)return [result]
  const pieces=sentence.split(/(?<=[,;:—])\s+/)
  if(pieces.length>1)return pieces.flatMap(fit)
  const words=sentence.split(' ');if(words.length<2)return []
  const half=Math.ceil(words.length/2)
  return [...fit(words.slice(0,half).join(' ')),...fit(words.slice(half).join(' '))]
}
function noise(n,seed){
  let a=(seed+0x9e3779b9)>>>0
  const random=()=>{a=(a+0x6d2b79f5)>>>0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296}
  const out=new Float32Array(n)
  for(let i=0;i<n;i+=2){const r=Math.sqrt(-2*Math.log(1-random())),th=2*Math.PI*random();out[i]=r*Math.cos(th);if(i+1<n)out[i+1]=r*Math.sin(th)}
  return out
}
async function utterance(phones,seed,question,profile,sentence){
  const expressive=profile.host, excited=expressive&&/!["…)]*$/.test(sentence), short=sentence.length<44
  const count=phones.ids.length,speed=profile.speed+(excited?.055:expressive&&short?.025:0)
  const pitch=profile.pitch+(excited?.55:expressive&&short?.15:0), range=profile.range+(excited?.06:0)
  const ints=v=>new ort.Tensor('int64',BigInt64Array.from(v.map(BigInt)),[1,count])
  const scalar=v=>new ort.Tensor('float32',Float32Array.of(v),[1])
  const floats=v=>new ort.Tensor('float32',v,[1,v.length])
  const run=async(n,off,boost)=>session.run({
    tokens:ints(phones.ids),stress:ints(phones.acento),voice:new ort.Tensor('int64',BigInt64Array.of(BigInt(profile.voice)),[1]),
    speed:scalar(speed),pitch_shift:scalar(pitch*Math.log(2)/12),pitch_range:scalar(range),
    noise:floats(n),pitch_offset:floats(off),voice_boost:floats(boost),
  })
  const zero=new Float32Array(1)
  let n=noise(config.hop*Math.min(config.max_frames,Math.ceil(16*count/speed)+64),seed),first
  try{first=await run(n,zero,zero)}catch{n=noise(config.hop*config.max_frames,seed);first=await run(n,zero,zero)}
  const durations=Array.from(first.durations.data,Number),length=durations.reduce((s,d)=>s+d,0)*config.hop
  let audio=first.audio.data.slice(0,length)
  const o={pitch:first.pitch.data,voicing:first.voicing.data,energy:first.energy.data,voice_ratio:first.voice_ratio.data,durations}
  const rise=question?SubidaPT.desvioSubida(o,phones.ids,phones.acento,config):null
  if(rise){
    const risen=await run(n,rise.desvio,zero)
    audio=risen.audio.data.slice(0,length)
    // Keep the rise where appropriate; avoid repeated heavyweight retries.
  }
  return audio
}
function encodeWav(samples){
  // Studio signal: retain the voice's natural pitch and articulation, remove
  // dead air, smooth peaks (no robot effect), and preserve a short human pause.
  const rate=config.sample_rate
  let lo=0,hi=samples.length,peak=0
  for(let i=0;i<samples.length;i++)peak=Math.max(peak,Math.abs(samples[i]))
  const threshold=Math.max(.004,peak*.012)
  while(lo<hi&&Math.abs(samples[lo])<threshold)lo++
  while(hi>lo&&Math.abs(samples[hi-1])<threshold)hi--
  lo=Math.max(0,lo-960);hi=Math.min(samples.length,hi+1680)
  const gain=Math.min(1.8,.89/Math.max(peak,.01)),len=hi-lo,wav=Buffer.alloc(44+len*2)
  wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(len*2,40)
  for(let i=0;i<len;i++){const fade=Math.min(1,(i+1)/96,(len-i)/144);wav.writeInt16LE(Math.round(Math.max(-.99,Math.min(.99,samples[lo+i]*gain*fade))*32767),44+2*i)}
  return wav
}
async function say(text,profile=vasco){
  const chunks=[];let seed=createHash('sha256').update(text).digest().readUInt32LE(0)
  for(const sentence of sentences(text)){
    const fitted=fit(sentence)
    for(let i=0;i<fitted.length;i++)chunks.push(await utterance(fitted[i],seed++,i===fitted.length-1&&SubidaPT.simNao(sentence),profile,sentence))
  }
  if(!chunks.length)throw Error('empty speech')
  const pause=Math.round(config.sample_rate*profile.pause)
  const samples=new Float32Array(chunks.reduce((s,c)=>s+c.length,0)+pause*(chunks.length-1));let at=0
  for(const c of chunks){samples.set(c,at);at+=c.length+pause}
  return encodeWav(samples)
}
// Batch build recordings using one initialized session. Runtime receives one
// bounded line via stdin. Never accept arbitrary remote text directly.
if(process.argv[2]==='--batch'){
  const pairs=JSON.parse(readFileSync(process.argv[3],'utf8'))
  for(const [text,destination,id] of pairs)writeFileSync(destination,await say(text,voiceProfile(id)))
}else{
  const text=readFileSync(0,'utf8').trim()
  if(!text||text.length>900)throw Error('invalid speech length')
  process.stdout.write(await say(text,voiceProfile(process.argv[2]==='--profile'?process.argv[3]:undefined)))
}
await session.release()
