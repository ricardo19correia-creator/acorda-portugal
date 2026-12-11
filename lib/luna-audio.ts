'use client'
import { getCallContact, LUNA_AID_ID } from './luna'

// Original two-second public archival excerpt, not a greeting or a quiz answer.
export const VENTURA_ARCHIVE_AUDIO = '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'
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

export async function prepareLunaAudio(contactId=LUNA_AID_ID) {
  if(!getCallContact(contactId))throw new Error('Contacto indisponível.')
  await activateLunaAudio()
  const ctx = getContext()
  if (!loading.has(contactId)) loading.set(contactId,Promise.all(LUNA_CLIPS.map(async clip => {
    const key=clipKey(contactId,clip)
    if (decoded.has(key)) return
    const base=contactId===LUNA_AID_ID ? '/audio/luna/' : '/audio/luna/v2/'+contactId+'/'
    const response = await fetch(base+clip+'.wav?v='+'10', {signal: AbortSignal.timeout(6000)})
    if (!response.ok) throw new Error('O áudio do contacto está temporariamente indisponível.')
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer())
    if (buffer.duration < 1) throw new Error('O áudio do contacto está indisponível.')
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
  if (ctx.state !== 'running') throw new Error('Toca em Ouvir para desbloquear o som.')
  let buffer: AudioBuffer | undefined
  if (base64) {
    try {
      const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
      buffer = await ctx.decodeAudioData(bytes.buffer)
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
  if(ctx.state!=='running')throw new Error('O som está bloqueado.')
  if(liveDecoded.has(data))return
  const buffer=await ctx.decodeAudioData(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer)
  if(buffer.duration<.2)throw new Error('A voz IA não está disponível.')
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
  if(ctx.state!=='running'||!buffer)throw new Error('O áudio está bloqueado.')
  const source=ctx.createBufferSource();source.buffer=buffer
  connectTelephone(source,ctx)
  current=source
  source.onended=()=>{if(current===source)current=undefined;source.disconnect();if(generation===request){clearVoiceNodes();onEnd()}}
  source.start()
  return true
}
