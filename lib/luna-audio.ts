'use client'
import { getCallContact, LUNA_AID_ID } from './luna'

export type LunaClip = 'hello' | 'bye' | 'a' | 'b' | 'c' | 'd' | 'unsure-a' | 'unsure-b' | 'unsure-c' | 'unsure-d'
export const LUNA_CLIPS: LunaClip[] = ['hello','bye','a','b','c','d','unsure-a','unsure-b','unsure-c','unsure-d']
let context: AudioContext | undefined
const decoded = new Map<string, AudioBuffer>()
const loading = new Map<string,Promise<void>>()
const clipKey=(id:string,clip:LunaClip)=>id+':'+clip
let current: AudioBufferSourceNode | undefined
let generation = 0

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
    const response = await fetch(base+clip+'.wav?v='+(contactId===LUNA_AID_ID?'8':'7'), {signal: AbortSignal.timeout(6000)})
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
  const isFallback=!buffer
  buffer ||= decoded.get(clipKey(contactId,clip))
  if (request !== generation) return false
  if (!buffer) throw new Error('A mensagem de voz não está disponível.')
  const source = ctx.createBufferSource()
  source.buffer = buffer
  if(isFallback)source.playbackRate.value=getCallContact(contactId)?.clipRate || 1
  source.connect(ctx.destination)
  current = source
  source.onended = () => {
    if (current === source) current = undefined
    source.disconnect()
    if (generation === request) onEnd()
  }
  source.start()
  return true
}

// Live audio must never fall back to a prerecorded hint.
let liveDecoded: {data:string;buffer:AudioBuffer}|undefined
export async function prepareLiveAudio(data:string) {
  if(typeof data!=='string'||!data)throw new Error('A voz IA não está disponível.')
  const ctx=getContext()
  if(ctx.state!=='running')throw new Error('O som está bloqueado.')
  const buffer=await ctx.decodeAudioData(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer)
  if(buffer.duration<.2)throw new Error('A voz IA não está disponível.')
  liveDecoded={data,buffer}
}
const originalVoiceDetune: Record<string,number> = {
  AID_009: -35, AID_030: 45, // casual
  AID_021: -25, AID_034: -75, // firm
  AID_018: 35, AID_035: -35, // smooth
}
export async function playLiveAudio(data:string,onEnd:()=>void,contactId=LUNA_AID_ID) {
  stopLunaAudio()
  const request=generation
  if(liveDecoded?.data!==data)await prepareLiveAudio(data)
  if(generation!==request)return false
  const ctx=getContext()
  if(ctx.state!=='running'||!liveDecoded)throw new Error('O áudio está bloqueado.')
  const source=ctx.createBufferSource();source.buffer=liveDecoded.buffer
  if(source.detune)source.detune.value=originalVoiceDetune[contactId]||0
  source.connect(ctx.destination)
  current=source
  source.onended=()=>{if(current===source)current=undefined;source.disconnect();if(generation===request)onEnd()}
  source.start()
  return true
}
