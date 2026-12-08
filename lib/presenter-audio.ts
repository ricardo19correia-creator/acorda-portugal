'use client'

// Unlock once during the player's real gesture, before a fetched question is
// available. Android WebView, iOS and desktop then share the same audio path.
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
export function installPresenterAudioUnlock(){
  const unlock=()=>unlockPresenterAudio()
  window.addEventListener('pointerdown',unlock,{capture:true,passive:true})
  window.addEventListener('touchend',unlock,{capture:true,passive:true})
  window.addEventListener('keydown',unlock,{capture:true})
  return()=>{
    window.removeEventListener('pointerdown',unlock,true)
    window.removeEventListener('touchend',unlock,true)
    window.removeEventListener('keydown',unlock,true)
  }
}
