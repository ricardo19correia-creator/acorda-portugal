'use client'
import { getCallContact, LUNA_AID_ID, venturaArchiveClipUrl, VENTURA_ARCHIVE_CLIPS, type VenturaArchiveClip } from './luna'

export type LunaClip = 'hello' | 'bye' | 'a' | 'b' | 'c' | 'd' | 'unsure-a' | 'unsure-b' | 'unsure-c' | 'unsure-d'
export const LUNA_CLIPS: LunaClip[] = ['hello','bye','a','b','c','d','unsure-a','unsure-b','unsure-c','unsure-d']
let context: AudioContext | undefined
const decoded = new Map<string, AudioBuffer>()
const loading = new Map<string,Promise<void>>()
const clipKey=(id:string,clip:LunaClip)=>id+':'+clip
let current: AudioBufferSourceNode | undefined
let generation = 0
let voiceNodes: AudioNode[] = []
const clearVoiceNodes=()=>{for(const node of voiceNodes){try{node.disconnect()}catch{}}voiceNodes=[]}

// A wideband telephone channel: remove rumble, gently soften the very top
// end and level the speech. Do not distort, pitch-shift or add artificial noise.
function connectTelephone(source:AudioBufferSourceNode,ctx:AudioContext){
  const low=ctx.createBiquadFilter();low.type='highpass';low.frequency.value=105;low.Q.value=.55
  const high=ctx.createBiquadFilter();high.type='lowpass';high.frequency.value=6100;high.Q.value=.55
  const level=ctx.createDynamicsCompressor();level.threshold.value=-21;level.knee.value=18;level.ratio.value=2.2;level.attack.value=.012;level.release.value=.15
  source.connect(low);low.connect(high);high.connect(level);level.connect(ctx.destination)
  voiceNodes=[low,high,level]
}

// Native-feeling ringback and short connection/end cues. All scheduled nodes
// can be cancelled, and the same gesture-unlocked context is used as speech.
export function playCallTone(kind:'ring'|'connect'|'end',repeat=false){
  let ctx:AudioContext
  try{ctx=getContext()}catch{return()=>{}}
  const nodes=new Set<OscillatorNode>();let stopped=false
  const pulse=(freq:number,delay:number,length:number,volume:number)=>{
    const t=ctx.currentTime+delay,osc=ctx.createOscillator(),gain=ctx.createGain()
    osc.type='sine';osc.frequency.value=freq;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(volume,t+.018);gain.gain.setValueAtTime(volume,t+length-.035);gain.gain.linearRampToValueAtTime(0,t+length)
    osc.connect(gain);gain.connect(ctx.destination);nodes.add(osc);osc.onended=()=>{nodes.delete(osc);osc.disconnect();gain.disconnect()};osc.start(t);osc.stop(t+length+.01)
  }
  const play=()=>{if(stopped||ctx.state!=='running')return;try{
    if(kind==='ring'){pulse(425,0,.72,.035)}
    else if(kind==='connect'){pulse(740,0,.09,.024);pulse(990,.10,.12,.02)}
    else{pulse(425,0,.12,.026);pulse(340,.17,.13,.024)}
  }catch{}}
  play();const interval=repeat?setInterval(play,3200):undefined
  return()=>{stopped=true;if(interval)clearInterval(interval);for(const node of nodes){try{node.stop()}catch{}}}
}

export function getContext() {
  const Audio = window.AudioContext || (window as any).webkitAudioContext
  if (!Audio) throw new Error('O áudio não está disponível neste dispositivo.')
  if (!context || context.state === 'closed') context = new Audio()
  return context!
}

// Call directly from the player's tap, before any async auth/network operation.
// Validate the decoded signal, not just its duration. Silence is not a voice.
function audible(buffer:AudioBuffer,minDuration=.2) {
  if(!Number.isFinite(buffer.duration)||buffer.duration<minDuration)return false
  let peak=0, energy=0, count=0
  for(let channel=0;channel<buffer.numberOfChannels;channel++){
    const samples=buffer.getChannelData(channel)
    for(let i=0;i<samples.length;i++){
      const n=samples[i]
      if(!Number.isFinite(n))return false
      peak=Math.max(peak,Math.abs(n));energy+=n*n;count++
    }
  }
  return count>0&&peak>.005&&Math.sqrt(energy/count)>.0005
}
async function resumePlayback(ctx:AudioContext) {
  if(ctx.state==='running')return
  let timer:ReturnType<typeof setTimeout>|undefined
  try{
    await Promise.race([ctx.resume(),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('Som bloqueado. Toca em Ouvir.')),1800)})])
  }finally{if(timer)clearTimeout(timer)}
  if((ctx.state as string)!=='running')throw new Error('Som bloqueado. Toca em Ouvir.')
}
export async function activateLunaAudio() {
  const ctx = getContext()
  // Some Android WebViews require a source scheduled within the gesture.
  const wake = ctx.createBufferSource()
  wake.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
  wake.connect(ctx.destination)
  wake.start()
  await Promise.race([ctx.resume(), new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Toca novamente para ativar o som da chamada.')), 2500))])
  if (ctx.state !== 'running') throw new Error('O som está bloqueado. Toca novamente em Ligar.')
}

const venturaDecoded=new Map<VenturaArchiveClip,AudioBuffer>()
const venturaPending=new Map<VenturaArchiveClip,Promise<AudioBuffer>>()
function loadVenturaArchiveClip(ctx:AudioContext,id:VenturaArchiveClip) {
  const ready=venturaDecoded.get(id)
  if(ready)return Promise.resolve(ready)
  const pending=venturaPending.get(id)
  if(pending)return pending
  const load=(async()=>{
    const res=await fetch(venturaArchiveClipUrl(id),{signal:AbortSignal.timeout(6000)})
    if(!res.ok)throw new Error('Excerto indisponível.')
    const decoded=await ctx.decodeAudioData(await res.arrayBuffer())
    if(!audible(decoded,id.startsWith('letra-') ? .1 : .2)||decoded.duration>8)throw new Error('Excerto indisponível.')
    venturaDecoded.set(id,decoded)
    return decoded
  })().finally(()=>venturaPending.delete(id))
  venturaPending.set(id,load)
  return load
}
export async function prepareVenturaArchive() {
  const ctx=getContext()
  if(ctx.state!=='running')await activateLunaAudio()
  await Promise.all(['obrigado-convite','fazer-escolha','letra-a','letra-b','letra-c','letra-d'].map(id=>loadVenturaArchiveClip(ctx,id as VenturaArchiveClip)))
  // Optional variants never prevent the hint itself from working.
  void Promise.allSettled((Object.keys(VENTURA_ARCHIVE_CLIPS) as VenturaArchiveClip[]).map(id=>loadVenturaArchiveClip(ctx,id)))
}
export async function playVenturaArchive(id:VenturaArchiveClip,onEnd:()=>void) {
  stopLunaAudio()
  const request=generation
  const ctx=getContext()
  if(ctx.state!=='running')await activateLunaAudio()
  const clip=await loadVenturaArchiveClip(ctx,id)
  if(request!==generation)return false
  const source=ctx.createBufferSource()
  source.buffer=clip
  source.connect(ctx.destination)
  current=source
  source.onended=()=>{
    if(current===source)current=undefined
    source.disconnect()
    if(request===generation)onEnd()
  }
  source.start()
  return true
}

export async function prepareLunaAudio(contactId=LUNA_AID_ID) {
  if(!getCallContact(contactId))throw new Error('Contacto indisponível.')
  const ctx = getContext()
  if(ctx.state !== 'running') await activateLunaAudio()
  if (!loading.has(contactId)) loading.set(contactId,Promise.all(LUNA_CLIPS.map(async clip => {
    const key=clipKey(contactId,clip)
    if (decoded.has(key)) return
    const base=contactId===LUNA_AID_ID ? '/audio/luna/' : '/audio/luna/v2/'+contactId+'/'
    const response = await fetch(base+clip+'.wav?v='+'10', {signal: AbortSignal.timeout(6000)})
    if (!response.ok) throw new Error('O áudio do contacto está temporariamente indisponível.')
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer())
    if (!audible(buffer)) throw new Error('O áudio do contacto está indisponível.')
    decoded.set(key, buffer)
  })).then(() => {}).finally(() => { loading.delete(contactId) }))
  await loading.get(contactId)
  if (ctx.state !== 'running') throw new Error('O som está bloqueado neste dispositivo.')
}

export function stopLunaAudio() {
  generation++
  if (current) {
    current.onended = null
    try { current.stop() } catch {}
    current.disconnect()
    current = undefined
  }
  clearVoiceNodes()
}

export async function playLunaAudio(clip: LunaClip, base64: string | undefined, onEnd: () => void, contactId=LUNA_AID_ID) {
  stopLunaAudio()
  const request = generation
  const ctx = getContext()
  await resumePlayback(ctx)
  let buffer: AudioBuffer | undefined
  if (base64) {
    try {
      const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
      buffer = await ctx.decodeAudioData(bytes.buffer)
      if(!audible(buffer))buffer=undefined
    } catch { /* If generative audio cannot decode, the verified clip still works. */ }
  }
  buffer ||= decoded.get(clipKey(contactId,clip))
  if (request !== generation) return false
  if (!buffer) throw new Error('A mensagem de voz não está disponível.')
  const source = ctx.createBufferSource()
  source.buffer = buffer
  connectTelephone(source,ctx)
  current = source
  source.onended = () => {
    if (current === source) current = undefined
    source.disconnect()
    if (generation === request) {clearVoiceNodes();onEnd()}
  }
  source.start()
  return true
}

// Live audio must never fall back to a prerecorded hint.
const liveDecoded=new Map<string,AudioBuffer>()
export async function prepareLiveAudio(data:string) {
  if(typeof data!=='string'||!data)throw new Error('A voz IA não está disponível.')
  const ctx=getContext()
  await resumePlayback(ctx)
  if(liveDecoded.has(data))return
  const buffer=await ctx.decodeAudioData(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer)
  if(!audible(buffer))throw new Error('A voz IA devolveu áudio silencioso.')
  liveDecoded.set(data,buffer)
  while(liveDecoded.size>5)liveDecoded.delete(liveDecoded.keys().next().value!)
}
export async function playLiveAudio(data:string,onEnd:()=>void,contactId=LUNA_AID_ID) {
  stopLunaAudio()
  const request=generation
  if(!liveDecoded.has(data))await prepareLiveAudio(data)
  if(generation!==request)return false
  const ctx=getContext()
  const buffer=liveDecoded.get(data)
  await resumePlayback(ctx)
  if(generation!==request)return false
  if(!buffer||!audible(buffer))throw new Error('A resposta de voz está indisponível.')
  const source=ctx.createBufferSource();source.buffer=buffer
  connectTelephone(source,ctx)
  current=source
  source.onended=()=>{if(current===source)current=undefined;source.disconnect();if(generation===request){clearVoiceNodes();onEnd()}}
  source.start()
  return true
}
