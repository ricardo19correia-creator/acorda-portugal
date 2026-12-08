'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import {useGamePreference} from '@/components/settings/GamePreferenceSync'
import {portugueseVoice,PRESENTER_MAX_SPEECH_MS,presenterSpeechUrl} from '@/lib/presenter'
import {presenterAudioContext,unlockPresenterAudio} from '@/lib/presenter-audio'
import {cleanQuestionPrompt} from '@/src/lib/cleanPrompt'
import clips from '@/lib/presenter-clips.json'

type SpeechStatus='idle'|'loading'|'speaking'|'ready'|'unavailable'
export function usePresenterVoice({line,speechKey,questionId,enabled}:{line:string;speechKey:string;questionId?:string;enabled:boolean}){
  const voicesEnabled=useGamePreference('voices')
  const [status,setStatus]=useState<SpeechStatus>('idle')
  const [mouth,setMouth]=useState<0|1|2>(0)
  const [visible,setVisible]=useState(true),[attempt,setAttempt]=useState(0)
  const heard=useRef(''),pending=useRef<(()=>void)|null>(null)
  const replay=useCallback(()=>{
    unlockPresenterAudio()
    if(pending.current)pending.current()
    else setAttempt(n=>n+1)
  },[])
  useEffect(()=>{
    window.dispatchEvent(new CustomEvent('ap-presenter-speaking',{detail:status==='speaking'}))
    return()=>{window.dispatchEvent(new CustomEvent('ap-presenter-speaking',{detail:false}))}
  },[status])
  useEffect(()=>{
    const sync=()=>setVisible(!document.hidden)
    sync();document.addEventListener('visibilitychange',sync)
    return()=>document.removeEventListener('visibilitychange',sync)
  },[])
  useEffect(()=>{
    setStatus('idle');setMouth(0)
    const playKey=speechKey+':'+attempt
    if(!enabled||!voicesEnabled||!visible||!line||heard.current===playKey)return
    const controller=new AbortController(),synth=window.speechSynthesis
    const recorded=(clips as Record<string,string>)[line]
    const ctx=presenterAudioContext()
    let disposed=false,started=false,finished=false
    let source:AudioBufferSourceNode|undefined,analyser:AnalyserNode|undefined,gain:GainNode|undefined
    let media:HTMLAudioElement|undefined,mediaUrl:string|undefined,utterance:SpeechSynthesisUtterance|undefined
    let watch:ReturnType<typeof setTimeout>|undefined,requestTimer:ReturnType<typeof setTimeout>|undefined
    let nativeTimer:ReturnType<typeof setTimeout>|undefined,motion=0
    const live=()=>!disposed&&!document.hidden
    const stopMotion=()=>{clearTimeout(watch);if(motion)cancelAnimationFrame(motion);motion=0;if(live())setMouth(0)}
    const finish=(state:SpeechStatus='idle')=>{
      if(!live()||finished)return
      finished=state!=='ready';pending.current=null;stopMotion();setStatus(state)
    }
    const start=()=>{
      if(!live()||started||finished)return
      started=true;pending.current=null;heard.current=playKey;setStatus('speaking')
      watch=setTimeout(()=>{
        if(source)try{source.stop()}catch{}
        if(media)media.pause()
        if(utterance){utterance.onend=null;utterance.onerror=null;synth?.cancel()}
        finish()
      },PRESENTER_MAX_SPEECH_MS)
      if(analyser){
        const samples=new Uint8Array(analyser.fftSize);let last=0,previous=0
        const update=(now:number)=>{
          if(!live()||finished)return
          if(now-last>37){
            analyser!.getByteTimeDomainData(samples)
            let sum=0;for(const value of samples){const x=(value-128)/128;sum+=x*x}
            const rms=Math.sqrt(sum/samples.length)
            previous=previous*.31+rms*.69
            setMouth(previous<.018?0:previous<.072?1:2)
            last=now
          }
          motion=requestAnimationFrame(update)
        }
        motion=requestAnimationFrame(update)
      }else{
        // Native-device fallback (the main route uses real waveform amplitude).
        let next=0
        const update=(now:number)=>{
          if(!live()||finished)return
          if(now>=next){setMouth(([1,2,1,0,2,1,0] as const)[Math.floor(now/140)%7]);next=now+120}
          motion=requestAnimationFrame(update)
        }
        motion=requestAnimationFrame(update)
      }
    }
    const queue=(play:()=>void)=>{
      if(!live()||finished)return
      pending.current=play;setStatus('ready')
    }
    const playDecoded=(buffer:AudioBuffer)=>{
      if(!live()||started||finished)return
      if(!ctx)return
      if(ctx.state!=='running'){queue(()=>{unlockPresenterAudio();if(ctx.state==='running')playDecoded(buffer)});return}
      pending.current=null
      try{
        source=ctx.createBufferSource();source.buffer=buffer
        analyser=ctx.createAnalyser();analyser.fftSize=512
        gain=ctx.createGain();gain.gain.value=.93
        source.connect(analyser);analyser.connect(gain);gain.connect(ctx.destination)
        source.onended=()=>finish();source.start();start()
      }catch{finish('unavailable')}
    }
    const stateChanged=()=>{if(ctx?.state==='running'&&live()&&pending.current)pending.current()}
    ctx?.addEventListener('statechange',stateChanged)
    const playMedia=()=>{
      if(!live()||!media||started||finished)return
      void media.play().catch(e=>{
        if(!live()||started||finished)return
        if(e?.name==='NotAllowedError')queue(playMedia)
        else finish('unavailable')
      })
    }
    const gesture=()=>{if(live()&&pending.current){unlockPresenterAudio();pending.current()}}
    document.addEventListener('pointerdown',gesture,{capture:true,passive:true})
    document.addEventListener('touchend',gesture,{capture:true,passive:true})
    document.addEventListener('keydown',gesture,true)
    const useNative=()=>{
      if(!live()||started||finished)return
      clearTimeout(requestTimer)
      const voice=portugueseVoice(synth?.getVoices()||[])
      if(!voice||typeof SpeechSynthesisUtterance==='undefined'){finish('unavailable');return}
      try{
        utterance=new SpeechSynthesisUtterance(line);utterance.voice=voice;utterance.lang='pt-PT';utterance.rate=1;utterance.pitch=.94;utterance.volume=.9
        utterance.onstart=()=>{clearTimeout(nativeTimer);start()}
        utterance.onend=()=>finish()
        utterance.onerror=()=>finish('unavailable')
        synth.cancel();synth.speak(utterance)
        nativeTimer=setTimeout(()=>{if(!started){synth.cancel();finish('unavailable')}},1800)
      }catch{finish('unavailable')}
    }
    const load=async()=>{
      setStatus('loading')
      requestTimer=setTimeout(()=>controller.abort(),11500)
      try{
        const url=recorded||await presenterSpeechUrl(cleanQuestionPrompt(line))
        let response=await fetch(url,{signal:controller.signal})
        if(!response.ok&&response.status===503&&!recorded){await new Promise(r=>setTimeout(r,500));response=await fetch(url,{signal:controller.signal})}
        if(!response.ok)throw Error('voice')
        const bytes=await response.arrayBuffer()
        clearTimeout(requestTimer)
        if(!live())return
        if(bytes.byteLength<100)throw Error('empty speech')
        if(ctx){
          try{
            const decoded=await ctx.decodeAudioData(bytes.slice(0))
            if(!live())return
            playDecoded(decoded);return
          }catch{ /* HTML audio fallback for unusual codecs / WebViews. */ }
        }
        if(!live())return
        mediaUrl=URL.createObjectURL(new Blob([bytes],{type:response.headers.get('Content-Type')||'audio/wav'}))
        media=new Audio(mediaUrl);media.preload='auto';media.volume=.93
        media.onplaying=start;media.onended=()=>finish();media.onerror=()=>finish('unavailable')
        playMedia()
      }catch{if(live())useNative()}
    }
    void load()
    return()=>{
      disposed=true;controller.abort();pending.current=null
      clearTimeout(requestTimer);clearTimeout(nativeTimer);stopMotion()
      ctx?.removeEventListener('statechange',stateChanged)
      document.removeEventListener('pointerdown',gesture,true)
      document.removeEventListener('touchend',gesture,true)
      document.removeEventListener('keydown',gesture,true)
      if(source){source.onended=null;try{source.stop()}catch{}source.disconnect()}
      analyser?.disconnect();gain?.disconnect()
      if(utterance){utterance.onstart=null;utterance.onend=null;utterance.onerror=null;synth?.cancel()}
      if(media){media.onplaying=null;media.onended=null;media.onerror=null;media.pause();media.removeAttribute('src');media.load()}
      if(mediaUrl)URL.revokeObjectURL(mediaUrl)
    }
  },[line,speechKey,questionId,enabled,visible,voicesEnabled,attempt])
  return {status,mouth,replay}
}
