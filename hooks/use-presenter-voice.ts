'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import {useGamePreference} from '@/components/settings/GamePreferenceSync'
import {portugueseVoice,presenterDelivery,PRESENTER_NAME,PRESENTER_MAX_SPEECH_MS} from '@/lib/presenter'
import {presenterAudioContext,unlockPresenterAudio,preparePresenterAudio} from '@/lib/presenter-audio'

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
    let disposed=false,finished=false,index=0,clipStarted=false
    let source:AudioBufferSourceNode|undefined,analyser:AnalyserNode|undefined,gain:GainNode|undefined,media:HTMLAudioElement|undefined,mediaUrl:string|undefined,utterance:SpeechSynthesisUtterance|undefined
    let watchdog:ReturnType<typeof setTimeout>|undefined,nativeTimer:ReturnType<typeof setTimeout>|undefined,frame=0
    const live=()=>!disposed&&!document.hidden
    const release=()=>{
      clearTimeout(watchdog);clearTimeout(nativeTimer);cancelAnimationFrame(frame);frame=0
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
      clipStarted=true;pending.current=null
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
    const playMedia=()=>{if(!live()||finished||clipStarted||!media)return;void media.play().catch(e=>{if(!live()||finished)return;if(e?.name==='NotAllowedError')queue(playMedia);else useNative(sequence[index])})}
    const stateChanged=()=>{if(ctx?.state==='running'&&live()&&pending.current)pending.current()}
    const gesture=()=>{if(live()&&pending.current){unlockPresenterAudio();pending.current()}}
    ctx?.addEventListener('statechange',stateChanged)
    document.addEventListener('pointerdown',gesture,{capture:true,passive:true})
    document.addEventListener('touchend',gesture,{capture:true,passive:true})
    document.addEventListener('keydown',gesture,true)
    function useNative(text:string){
      if(!live()||finished||clipStarted)return
      const voice=portugueseVoice(synth?.getVoices()||[])
      if(!voice||typeof SpeechSynthesisUtterance==='undefined'){if(index<sequence.length-1)advance();else finish('unavailable');return}
      try{
        utterance=new SpeechSynthesisUtterance(text);utterance.voice=voice;utterance.lang='pt-PT';utterance.rate=delivery.rate;utterance.pitch=delivery.pitch;utterance.volume=.9
        utterance.onstart=()=>{clearTimeout(nativeTimer);started()};utterance.onend=advance
        utterance.onerror=()=>{if(index<sequence.length-1)advance();else finish('unavailable')}
        synth.cancel();synth.speak(utterance)
        nativeTimer=setTimeout(()=>{if(!clipStarted){if(index<sequence.length-1)advance();else finish('unavailable')}},1800)
      }catch{if(index<sequence.length-1)advance();else finish('unavailable')}
    }
    async function playNext(){
      if(!live()||finished)return
      const current=index;setStatus('loading')
      const {audio}=await prepared[current]
      if(!live()||finished||index!==current)return
      if(!audio){useNative(sequence[current]);return}
      if(audio.buffer&&ctx){playBuffer(audio.buffer);return}
      mediaUrl=URL.createObjectURL(new Blob([audio.bytes],{type:audio.type}))
      media=new Audio(mediaUrl);media.preload='auto';media.volume=.93;media.playbackRate=delivery.rate
      media.onplaying=started;media.onended=advance;media.onerror=()=>useNative(sequence[current]);playMedia()
    }
    void playNext()
    return()=>{disposed=true;pending.current=null;ctx?.removeEventListener('statechange',stateChanged);document.removeEventListener('pointerdown',gesture,true);document.removeEventListener('touchend',gesture,true);document.removeEventListener('keydown',gesture,true);release()}
  },[line,speechKey,questionId,enabled,visible,voicesEnabled,intro,attempt,identity])
  return {status,mouth,replay}
}
