'use client'
import { useEffect, useRef, useState } from 'react'
import { useGamePreference } from '@/components/settings/GamePreferenceSync'
import { auth } from '@/lib/firebase'
import { portugueseVoice, PRESENTER_MAX_SPEECH_MS } from '@/lib/presenter'
import clips from '@/lib/presenter-clips.json'

type SpeechStatus = 'idle'|'loading'|'speaking'|'unavailable'
export function usePresenterVoice({line,speechKey,questionId,enabled}:{line:string;speechKey:string;questionId?:string;enabled:boolean}) {
  const voicesEnabled=useGamePreference('voices')
  const [status,setStatus]=useState<SpeechStatus>('idle')
  const [mouth,setMouth]=useState<0|1|2>(0)
  const [visible,setVisible]=useState(true)
  const generation=useRef(0),heard=useRef('')
  useEffect(()=>{window.dispatchEvent(new CustomEvent('ap-presenter-speaking',{detail:status==='speaking'}));return()=>{window.dispatchEvent(new CustomEvent('ap-presenter-speaking',{detail:false}))}},[status])
  useEffect(()=>{const sync=()=>setVisible(!document.hidden);sync();document.addEventListener('visibilitychange',sync);return()=>document.removeEventListener('visibilitychange',sync)},[])
  useEffect(()=>{
    setStatus('idle');setMouth(0)
    if(!enabled||!voicesEnabled||!visible||!line||heard.current===speechKey)return
    const id=++generation.current,synth=window.speechSynthesis,recorded=(clips as Record<string,string>)[line],controller=new AbortController()
    let utterance:SpeechSynthesisUtterance|null=null,media:HTMLAudioElement|null=null,audioUrl:string|null=null
    let retry:ReturnType<typeof setTimeout>|undefined,startTimer:ReturnType<typeof setTimeout>|undefined,watchdog:ReturnType<typeof setTimeout>|undefined,articulation:ReturnType<typeof setInterval>|undefined
    let active=false,triedCloud=false,started=false,disposed=false
    const live=()=>!disposed&&generation.current===id&&!document.hidden
    const stopMotion=()=>{clearInterval(articulation);clearTimeout(watchdog);if(live())setMouth(0)}
    const finish=(state:SpeechStatus='idle')=>{if(!live())return;stopMotion();clearTimeout(startTimer);setStatus(state);active=false}
    const animate=()=>{if(!live())return;started=true;heard.current=speechKey;setStatus('speaking');clearTimeout(startTimer)
      let frame=0;setMouth(1);articulation=setInterval(()=>{if(!live())return;frame++;setMouth(([1,0,2,1,2,0] as const)[frame%6])},105)
      watchdog=setTimeout(()=>{if(!live())return;finish();if(utterance){utterance.onend=null;utterance.onerror=null;synth?.cancel()}media?.pause()},PRESENTER_MAX_SPEECH_MS)
    }
    const playAudio=async(src:string)=>{
      media=new Audio(src);media.preload='auto';media.volume=.88
      media.onplaying=()=>{if(!started)animate()};media.onended=()=>finish();media.onerror=()=>finish('unavailable')
      await media.play()
    }
    const fallback=async()=>{
      if(!live()||started||triedCloud)return
      triedCloud=true;clearTimeout(startTimer)
      if(utterance){utterance.onend=null;utterance.onerror=null;utterance.onstart=null;synth?.cancel();utterance=null}
      if(!questionId&&!recorded){finish('unavailable');return}
      setStatus('loading')
      try{
        if(recorded){await playAudio(recorded);return}
        const token=await auth.currentUser?.getIdToken()
        if(!token||!live())throw Error('voice')
        const init={method:'POST',credentials:'same-origin' as const,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({questionId,prompt:line}),signal:controller.signal}
        let r=await fetch('/api/presenter/speech',init)
        for(let i=0;r.status===202&&i<3&&live();i++){await new Promise(resolve=>setTimeout(resolve,1300));if(!live())return;r=await fetch('/api/presenter/speech',init)}
        if(!r.ok||r.status===202||!live())throw Error('voice')
        const blob=await r.blob();if(!live()||!blob.size)throw Error('voice')
        audioUrl=URL.createObjectURL(blob);await playAudio(audioUrl)
      }catch{if(live())finish('unavailable')}
    }
    const trySpeak=()=>{
      if(!live()||active||triedCloud)return
      const voice=portugueseVoice(synth?.getVoices()||[])
      if(!voice||typeof SpeechSynthesisUtterance==='undefined')return
      active=true;clearTimeout(retry)
      try{
        utterance=new SpeechSynthesisUtterance(line);utterance.voice=voice;utterance.lang='pt-PT';utterance.rate=1;utterance.pitch=.94;utterance.volume=.9
        utterance.onstart=()=>{if(live()&&!started)animate()}
        utterance.onboundary=e=>{if(live()&&started){const c=line.charAt(e.charIndex).toLowerCase();setMouth(/[ouóôõ]/.test(c)?2:1)}}
        utterance.onend=()=>finish()
        utterance.onerror=()=>{if(live()&&!started)void fallback();else finish()}
        setStatus('loading');synth.cancel();synth.speak(utterance)
        startTimer=setTimeout(()=>{if(!started)void fallback()},1400)
      }catch{void fallback()}
    }
    // Static recordings first; allow asynchronously available European Portuguese device voices.
    if(recorded)void fallback()
    else {trySpeak();if(!active){synth?.addEventListener('voiceschanged',trySpeak);retry=setTimeout(()=>{if(!active)void fallback()},700)}}
    return()=>{
      disposed=true;generation.current++;controller.abort()
      clearTimeout(retry);clearTimeout(startTimer);clearTimeout(watchdog);clearInterval(articulation)
      synth?.removeEventListener('voiceschanged',trySpeak)
      if(utterance){utterance.onstart=null;utterance.onend=null;utterance.onerror=null;utterance.onboundary=null;if(active)synth?.cancel()}
      if(media){media.onplaying=null;media.onended=null;media.onerror=null;media.pause();media.removeAttribute('src');media.load()}
      if(audioUrl)URL.revokeObjectURL(audioUrl)
    }
  },[line,speechKey,questionId,enabled,visible,voicesEnabled])
  return {status,mouth}
}
