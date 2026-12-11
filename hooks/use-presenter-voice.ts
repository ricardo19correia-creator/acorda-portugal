'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import {useGamePreference} from '@/components/settings/GamePreferenceSync'
import {portugueseVoice,presenterDelivery,PRESENTER_NAME,PRESENTER_MAX_SPEECH_MS} from '@/lib/presenter'
import {presenterAudioContext,unlockPresenterAudio,preparePresenterAudio,recordedPresenterUrl} from '@/lib/presenter-audio'

type SpeechStatus='idle'|'loading'|'speaking'|'ready'|'unavailable'
export function usePresenterVoice({line,speechKey,questionId,enabled,intro,identity=PRESENTER_NAME}:{identity?:string;line:string;speechKey:string;questionId?:string;enabled:boolean;intro?:string}){
  const voicesEnabled=useGamePreference('voices')
  const [status,setStatus]=useState<SpeechStatus>('idle'),[mouth,setMouth]=useState(0)
  const [visible,setVisible]=useState(true),[attempt,setAttempt]=useState(0)
  const heard=useRef(''),introHeard=useRef(''),pending=useRef<(()=>void)|null>(null)
  const replay=useCallback(()=>{unlockPresenterAudio();if(pending.current)pending.current();else setAttempt(n=>n+1)},[])
  useEffect(()=>{
    window.dispatchEvent(new CustomEvent('ap-presenter-speaking',{detail:status==='speaking'}))
    return()=>{window.dispatchEvent(new CustomEvent('ap-presenter-speaking',{detail:false}))}
  },[status])
  useEffect(()=>{const sync=()=>setVisible(!document.hidden);sync();document.addEventListener('visibilitychange',sync);return()=>document.removeEventListener('visibilitychange',sync)},[])
  useEffect(()=>{
    setStatus('idle');setMouth(0)
    const playKey=speechKey+':'+attempt
    if(!enabled||!voicesEnabled||!visible||!line||heard.current===playKey)return
    const ctx=presenterAudioContext(),synth=window.speechSynthesis
    const delivery=presenterDelivery(identity)
    const introLine=intro&&introHeard.current!==speechKey?intro:undefined
    const sequence=[...(introLine?[introLine]:[]),line]
    // Preload real question at the same time that the short recorded welcome
    // starts. Later rounds have been decoded before the transition.
    const prepared=sequence.map(text=>preparePresenterAudio(text).then(audio=>({audio}),()=>({audio:undefined})))
    // Never let an unprepared network request delay an available recorded greeting or local Portuguese speech.
    let disposed=false,finished=false,index=0,clipStarted=false
    let source:AudioBufferSourceNode|undefined,analyser:AnalyserNode|undefined,gain:GainNode|undefined,media:HTMLAudioElement|undefined,mediaUrl:string|undefined,utterance:SpeechSynthesisUtterance|undefined
    let watchdog:ReturnType<typeof setTimeout>|undefined,nativeTimer:ReturnType<typeof setTimeout>|undefined,mediaTimer:ReturnType<typeof setTimeout>|undefined,frame=0
    const live=()=>!disposed&&!document.hidden
    const release=()=>{
      clearTimeout(watchdog);clearTimeout(nativeTimer);clearTimeout(mediaTimer);cancelAnimationFrame(frame);frame=0
      if(source){source.onended=null;try{source.stop()}catch{}source.disconnect();source=undefined}
      analyser?.disconnect();analyser=undefined;gain?.disconnect();gain=undefined
      if(utterance){utterance.onstart=null;utterance.onend=null;utterance.onerror=null;synth?.cancel();utterance=undefined}
      if(media){media.onplaying=null;media.onended=null;media.onerror=null;media.pause();media.removeAttribute('src');media.load();media=undefined}
      if(mediaUrl){URL.revokeObjectURL(mediaUrl);mediaUrl=undefined}
    }
    const finish=(state:SpeechStatus='idle')=>{if(!live()||finished)return;finished=true;pending.current=null;release();setMouth(0);setStatus(state);if(state==='idle')heard.current=playKey}
    const advance=()=>{if(!live()||finished)return;release();setMouth(0);index++;clipStarted=false;if(index>=sequence.length)finish();else void playNext()}
    const started=()=>{
      if(!live()||finished||clipStarted)return
      clipStarted=true;pending.current=null;clearTimeout(mediaTimer)
      if(introLine&&index===0)introHeard.current=speechKey
      setStatus('speaking')
      watchdog=setTimeout(advance,PRESENTER_MAX_SPEECH_MS)
      const samples=analyser?new Uint8Array(analyser.fftSize):null
      let last=0,previous=0
      const update=(now:number)=>{
        if(!live()||finished||!clipStarted)return
        if(now-last>32){
          let value=0
          if(samples&&analyser){
            analyser.getByteTimeDomainData(samples)
            let sum=0;for(const b of samples){const x=(b-128)/128;sum+=x*x}
            const rms=Math.sqrt(sum/samples.length)
            value=Math.min(1,Math.max(0,(rms-.012)*10.8))
          }else value=Math.max(0,Math.sin(now*.043)*.55+.25)
          previous=previous*.3+value*.7;setMouth(previous);last=now
        }
        frame=requestAnimationFrame(update)
      }
      frame=requestAnimationFrame(update)
    }
    const queue=(play:()=>void)=>{if(!live()||finished)return;pending.current=play;setStatus('ready')}
    const playBuffer=(buffer:AudioBuffer)=>{
      if(!live()||finished||clipStarted||!ctx)return
      if(ctx.state!=='running'){queue(()=>{unlockPresenterAudio();if(ctx.state==='running')playBuffer(buffer)});return}
      pending.current=null
      try{
        source=ctx.createBufferSource();source.buffer=buffer;source.playbackRate.value=delivery.rate
        analyser=ctx.createAnalyser();analyser.fftSize=512
        gain=ctx.createGain();gain.gain.value=.93
        source.connect(analyser);analyser.connect(gain);gain.connect(ctx.destination)
        source.onended=advance;source.start();started()
      }catch{useNative(sequence[index])}
    }
    const playMedia=()=>{const target=media;if(!live()||finished||clipStarted||!target)return;void target.play().catch(e=>{if(!live()||finished||clipStarted||media!==target)return;if(e?.name==='NotAllowedError'){clearTimeout(mediaTimer);queue(playMedia)}else target.onerror?.(new Event('error'))})}
    const stateChanged=()=>{if(ctx?.state==='running'&&live()&&pending.current)pending.current()}
    const gesture=()=>{if(live()&&pending.current){unlockPresenterAudio();pending.current()}}
    ctx?.addEventListener('statechange',stateChanged)
    document.addEventListener('pointerdown',gesture,{capture:true,passive:true})
    document.addEventListener('touchend',gesture,{capture:true,passive:true})
    document.addEventListener('keydown',gesture,true)
    function useNative(text:string,onFailure?:()=>void){
      const fail=()=>{if(!live()||finished||clipStarted)return;release();if(onFailure)onFailure();else if(index<sequence.length-1)advance();else finish('unavailable')}
      if(!live()||finished||clipStarted)return
      const voice=portugueseVoice(synth?.getVoices()||[])
      if(!voice||typeof SpeechSynthesisUtterance==='undefined'){fail();return}
      try{
        utterance=new SpeechSynthesisUtterance(text);utterance.voice=voice;utterance.lang='pt-PT';utterance.rate=delivery.rate;utterance.pitch=delivery.pitch;utterance.volume=.9
        utterance.onstart=()=>{clearTimeout(nativeTimer);started()};utterance.onend=advance
        utterance.onerror=()=>{if(clipStarted)advance();else fail()}
        synth.cancel();synth.speak(utterance)
        nativeTimer=setTimeout(()=>{if(!clipStarted)fail()},1100)
      }catch{fail()}
    }
    async function playNext(){
      if(!live()||finished)return
      const current=index;setStatus('loading')
      const text=sequence[current],recorded=recordedPresenterUrl(text)
      const valid=()=>live()&&!finished&&!clipStarted&&index===current
      const unavailable=()=>{if(!valid())return;if(current<sequence.length-1)advance();else finish('unavailable')}
      const localAvailable=()=>Boolean(portugueseVoice(synth?.getVoices()||[]))
      const startMedia=(url:string,onError:()=>void)=>{
        if(!valid())return
        media=new Audio(url);media.preload='auto';media.volume=.93;media.playbackRate=delivery.rate
        const failure=()=>{if(!valid())return;release();onError()}
        media.onplaying=started;media.onended=advance;media.onerror=failure
        mediaTimer=setTimeout(failure,1800);playMedia()
      }
      const startPrepared=(audio:Awaited<ReturnType<typeof preparePresenterAudio>>|undefined,nativeAllowed=true)=>{
        if(!valid())return
        if(!audio){if(nativeAllowed)useNative(text);else unavailable();return}
        if(audio.buffer&&ctx){playBuffer(audio.buffer);return}
        mediaUrl=URL.createObjectURL(new Blob([audio.bytes],{type:audio.type}))
        startMedia(mediaUrl,()=>{if(nativeAllowed)useNative(text);else unavailable()})
      }
      const waitOriginal=(nativeAllowed=true)=>{void prepared[current].then(({audio})=>startPrepared(audio,nativeAllowed))}
      // The short greeting is a bundled recording, not an AI request.
      // Prefer the already decoded clip; a direct media path avoids waiting for decoding.
      const first=await Promise.race([prepared[current],new Promise<null>(resolve=>setTimeout(()=>resolve(null),recorded?180:750))])
      if(!valid())return
      if(first?.audio){startPrepared(first.audio);return}
      if(recorded){
        startMedia(recorded,()=>{if(localAvailable())useNative(text,()=>waitOriginal(false));else waitOriginal(false)})
        return
      }
      if(localAvailable()){useNative(text,()=>waitOriginal(false));return}
      if(first===null)waitOriginal();else unavailable()
    }
    void playNext()
    return()=>{disposed=true;pending.current=null;ctx?.removeEventListener('statechange',stateChanged);document.removeEventListener('pointerdown',gesture,true);document.removeEventListener('touchend',gesture,true);document.removeEventListener('keydown',gesture,true);release()}
  },[line,speechKey,questionId,enabled,visible,voicesEnabled,intro,attempt,identity])
  return {status,mouth,replay}
}
