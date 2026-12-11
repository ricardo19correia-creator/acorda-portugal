'use client'
import {PRESENTER_WELCOME,presenterSpeechUrl} from '@/lib/presenter'
import {cleanQuestionPrompt} from '@/src/lib/cleanPrompt'
import clips from '@/lib/presenter-clips.json'
import {getGamePreference} from '@/lib/game-preferences'

let context:AudioContext|undefined
export function presenterAudioContext(){
  if(typeof window==='undefined')return
  const Ctor=window.AudioContext||(window as typeof window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext
  if(!Ctor)return
  try {if(!context||context.state==='closed')context=new Ctor();return context}catch{return}
}
export function unlockPresenterAudio(){
  const ctx=presenterAudioContext()
  if(ctx&&ctx.state!=='running')void ctx.resume().catch(()=>{})
}
type Prepared={bytes:ArrayBuffer;buffer?:AudioBuffer;type:string}
const cache=new Map<string,Promise<Prepared>>()
const maxEntries=18
export function recordedPresenterUrl(line:string){const url=(clips as Record<string,string>)[line.trim()];return url?url+'?v=4':undefined}
export function preparePresenterAudio(line:string):Promise<Prepared>{
  const text=cleanQuestionPrompt(line.trim()).normalize('NFC')
  const existing=cache.get(text)
  if(existing){cache.delete(text);cache.set(text,existing);return existing}
  const job=(async()=>{
    const known=recordedPresenterUrl(text)
    const url=known||await presenterSpeechUrl(text)
    let response=await fetch(url,{signal:AbortSignal.timeout(known?10000:33000)})
    if(!response.ok&&response.status===503&&!known){await new Promise(r=>setTimeout(r,350));response=await fetch(url,{signal:AbortSignal.timeout(33000)})}
    if(!response.ok)throw Error('voice')
    const bytes=await response.arrayBuffer()
    if(bytes.byteLength<10000)throw Error('empty speech')
    const ctx=presenterAudioContext()
    let buffer:AudioBuffer|undefined
    if(ctx)try{buffer=await ctx.decodeAudioData(bytes.slice(0))}catch{}
    // Keep a successfully decoded fallback for this match rather than repeating cold synthesis.
    return {bytes,buffer,type:response.headers.get('Content-Type')||'audio/wav'}
  })().catch(e=>{cache.delete(text);throw e})
  cache.set(text,job)
  while(cache.size>maxEntries)cache.delete(cache.keys().next().value!)
  return job
}
export function warmPresenterLines(lines:readonly string[]){
  if(!getGamePreference('voices'))return
  // Only actual questions already provided to the local match, never answers.
  for(const line of lines.slice(0,3))if(line?.trim())void preparePresenterAudio(line).catch(()=>{})
}
export function installPresenterAudioUnlock(){
  let warmed=false
  const warm=()=>{if(!warmed&&getGamePreference('voices')){warmed=true;warmPresenterLines([PRESENTER_WELCOME,'Ora aí está! Muito bem!','Força, vamos à próxima.'])}}
  // Fetch and decode the welcome as soon as the application mounts, not when the first question appears.
  warm()
  const unlock=()=>{unlockPresenterAudio();warm()}
  window.addEventListener('pointerdown',unlock,{capture:true,passive:true})
  window.addEventListener('touchend',unlock,{capture:true,passive:true})
  window.addEventListener('keydown',unlock,{capture:true})
  return()=>{
    window.removeEventListener('pointerdown',unlock,true)
    window.removeEventListener('touchend',unlock,true)
    window.removeEventListener('keydown',unlock,true)
  }
}
