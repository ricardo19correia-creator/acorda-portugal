'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Mic, PhoneOff, PhoneCall, Send, Sparkles, Volume2, Loader2, MoonStar, ShieldCheck } from 'lucide-react'
import { getGamePreference } from '@/lib/game-preferences'
import { LUNA_MAX_TURNS, type LunaSession } from '@/lib/luna'
import { lunaRequest } from '@/hooks/use-luna-call'
import styles from './luna-call.module.css'

function chooseVoice() {
  const voices=window.speechSynthesis?.getVoices() || []
  const pt=voices.filter(v=>v.lang.toLowerCase().replace('_','-')==='pt-pt')
  return pt.find(v=>/joana|inês|ines|raquel|catarina|maria|female|am[aá]lia|helena/i.test(v.name)) || pt[0]
}
function wavFrom(samples:Float32Array[], rate:number) {
  const count=samples.reduce((n,a)=>n+a.length,0), source=new Float32Array(count)
  let offset=0;for(const a of samples){source.set(a,offset);offset+=a.length}
  const length=Math.floor(count*16000/rate), buffer=new ArrayBuffer(44+length*2), dv=new DataView(buffer)
  const tag=(i:number,s:string)=>{for(let j=0;j<s.length;j++)dv.setUint8(i+j,s.charCodeAt(j))}
  tag(0,'RIFF');dv.setUint32(4,36+length*2,true);tag(8,'WAVE');tag(12,'fmt ');dv.setUint32(16,16,true)
  dv.setUint16(20,1,true);dv.setUint16(22,1,true);dv.setUint32(24,16000,true);dv.setUint32(28,32000,true)
  dv.setUint16(32,2,true);dv.setUint16(34,16,true);tag(36,'data');dv.setUint32(40,length*2,true)
  for(let i=0;i<length;i++){const value=Math.max(-1,Math.min(1,source[Math.floor(i*rate/16000)]||0));dv.setInt16(44+i*2,value<0?value*32768:value*32767,true)}
  const bytes=new Uint8Array(buffer);let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(binary)
}

export function LunaCallModal({session,onClose}:{session:LunaSession;onClose:()=>void|Promise<void>}) {
  const [seconds,setSeconds]=useState(Math.max(0,Math.ceil((session.expiresAt-Date.now())/1000)))
  const [ringing,setRinging]=useState(true),[closing,setClosing]=useState(false),[busy,setBusy]=useState(false),[speaking,setSpeaking]=useState(false)
  const [recording,setRecording]=useState(false),[text,setText]=useState(''),[turns,setTurns]=useState(LUNA_MAX_TURNS)
  const [reply,setReply]=useState(''),[error,setError]=useState(''),[mode,setMode]=useState(session.ai?'ai':'local')
  const replyAudio=useRef<string|undefined>(undefined), audio=useRef<HTMLAudioElement|null>(null), controller=useRef<AbortController|null>(null), rec=useRef<(()=>void)|null>(null)
  const alive=useRef(true), closed=useRef(false), working=useRef(false), recordingNow=useRef(false)
  const dialog=useRef<HTMLDivElement|null>(null), focusBefore=useRef<HTMLElement|null>(null)
  const stopVoice=useCallback(()=>{
    audio.current?.pause();audio.current=null
    window.speechSynthesis?.cancel();setSpeaking(false)
  },[])
  const say=useCallback((message:string, base64?:string)=>{
    stopVoice()
    if(!getGamePreference('voices')) return
    if(base64){
      const player=new Audio('data:audio/wav;base64,'+base64);audio.current=player
      player.onended=()=>{if(alive.current)setSpeaking(false)}
      setSpeaking(true);void player.play().catch(()=>{if(alive.current)setSpeaking(false)})
      return
    }
    if(!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window))return
    const voice=chooseVoice()
    // Never force Brazilian/German etc. if a European Portuguese voice is unavailable.
    if(!voice)return
    const utterance=new SpeechSynthesisUtterance(message);utterance.lang='pt-PT';utterance.voice=voice;utterance.rate=1.04;utterance.pitch=.98
    utterance.onstart=()=>{if(alive.current)setSpeaking(true)}
    utterance.onend=utterance.onerror=()=>{if(alive.current)setSpeaking(false)}
    window.speechSynthesis.speak(utterance)
  },[stopVoice])
  const close=useCallback(()=>{
    if(closed.current)return
    closed.current=true;setClosing(true);controller.current?.abort();rec.current?.();stopVoice();void onClose()
  },[onClose,stopVoice])
  useEffect(()=>{
    alive.current=true
    focusBefore.current=document.activeElement as HTMLElement;dialog.current?.focus()
    const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')close();if(e.key==='Tab'&&dialog.current){const items=Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled])'));if(!items.length){e.preventDefault();return}if(e.shiftKey && (document.activeElement===items[0] || document.activeElement===dialog.current)){e.preventDefault();items.at(-1)?.focus()}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0]?.focus()}}}
    window.addEventListener('keydown',onKey)
    const previous=document.body.style.overflow;document.body.style.overflow='hidden'
    let ringAudio:AudioContext|undefined
    if(getGamePreference('sfx')){
      try {ringAudio=new AudioContext();const a=ringAudio.createOscillator(),gain=ringAudio.createGain();a.type='sine';a.frequency.value=425;gain.gain.setValueAtTime(.035,ringAudio.currentTime);gain.gain.setValueAtTime(0,ringAudio.currentTime+.36);gain.gain.setValueAtTime(.035,ringAudio.currentTime+.55);gain.gain.setValueAtTime(0,ringAudio.currentTime+.91);a.connect(gain);gain.connect(ringAudio.destination);a.start();a.stop(ringAudio.currentTime+.95);void ringAudio.resume().catch(()=>{})} catch {}
    }
    const ring=setTimeout(()=>{if(!alive.current||closed.current)return;setRinging(false);const greeting='Estou? Olá! Sou a Luna. Diz-me, qual é a pergunta?';setReply(greeting);say(greeting)},1100)
    const tick=setInterval(()=>{const n=Math.max(0,Math.ceil((session.expiresAt-Date.now())/1000));setSeconds(n);if(n===0)close()},150)
    return ()=>{alive.current=false;clearInterval(tick);clearTimeout(ring);if(ringAudio)void ringAudio.close().catch(()=>{});controller.current?.abort();rec.current?.();audio.current?.pause();window.speechSynthesis?.cancel();window.removeEventListener('keydown',onKey);document.body.style.overflow=previous;focusBefore.current?.focus()}
  },[session.expiresAt,say,close])
  async function send(input:string, recorded?:string){
    if(working.current || closed.current || turns<=0 || (!input.trim()&&!recorded))return
    working.current=true;setBusy(true);setError('');stopVoice();setText('')
    controller.current=new AbortController()
    try {
      const data=await lunaRequest({action:'turn',callId:session.callId,text:input,audio:recorded},controller.current.signal)
      if(!alive.current||closed.current)return
      replyAudio.current=data.audio || undefined;setReply(data.text);setTurns(data.turnsLeft);setMode(data.mode);say(data.text,data.audio)
    }catch(e){if(alive.current&&!closed.current)setError(e instanceof Error?e.message:'A ligação falhou. Tenta novamente.')}
    finally{working.current=false;if(alive.current)setBusy(false)}
  }
  async function record(){
    if(recordingNow.current||working.current||closed.current||turns<=0)return
    setError('');stopVoice()
    if(seconds<7){setError('Restam poucos segundos — usa o botão da pergunta.');return}
    if(!session.ai){
      const Recognition=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition
      if(!Recognition){setError('Reconhecimento de voz não disponível neste dispositivo. Escreve ou lê a pergunta à Luna.');return}
      try {
        const recognition=new Recognition();recognition.lang='pt-PT';recognition.continuous=false;recognition.interimResults=false
        recordingNow.current=true;setRecording(true)
        const timer=setTimeout(()=>recognition.stop(),5000)
        rec.current=()=>{clearTimeout(timer);recognition.abort()}
        recognition.onresult=(e:any)=>{if(!closed.current)void send(String(e.results?.[0]?.[0]?.transcript||'').slice(0,500))}
        recognition.onerror=()=>{if(alive.current&&!closed.current)setError('Não ouvi a tua voz. Usa a caixa de texto ou o botão da pergunta.')}
        recognition.onend=()=>{clearTimeout(timer);recordingNow.current=false;if(alive.current)setRecording(false);rec.current=null}
        recognition.start()
      }catch{recordingNow.current=false;setRecording(false);setError('Não foi possível iniciar o microfone.')}
      return
    }
    if(!navigator.mediaDevices?.getUserMedia){setError('Microfone indisponível. Escreve ou lê a pergunta à Luna.');return}
    recordingNow.current=true;setRecording(true)
    let stream:MediaStream|undefined, context:AudioContext|undefined
    try {
      stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}})
      if(closed.current||!alive.current){stream.getTracks().forEach(t=>t.stop());return}
      context=new AudioContext();await context.resume()
      const source=context.createMediaStreamSource(stream), processor=context.createScriptProcessor(4096,1,1), zero=context.createGain()
      zero.gain.value=0;const chunks:Float32Array[]=[]
      processor.onaudioprocess=e=>chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)))
      source.connect(processor);processor.connect(zero);zero.connect(context.destination)
      let finished=false
      const finish=(submit:boolean)=>{if(finished)return;finished=true;clearTimeout(timer);processor.disconnect();source.disconnect();zero.disconnect();stream?.getTracks().forEach(t=>t.stop());const rate=context!.sampleRate;void context!.close().catch(()=>{});rec.current=null;recordingNow.current=false;if(alive.current)setRecording(false);if(submit && chunks.length && alive.current && !closed.current)void send('',wavFrom(chunks,rate))}
      const timer=setTimeout(()=>finish(true),4500)
      rec.current=()=>finish(false)
    }catch{stream?.getTracks().forEach(t=>t.stop());if(context)void context.close().catch(()=>{});recordingNow.current=false;if(alive.current){setRecording(false);setError('Microfone não autorizado ou indisponível. Escreve a pergunta.')}}
  }
  if(typeof document==='undefined')return null
  const locked=ringing||closing||busy||recording||turns<=0||seconds<=0
  return createPortal(
    <div className={styles.overlay}>
      <div className={styles.card} role="dialog" aria-modal="true" aria-label="Ligação Misteriosa — Luna" tabIndex={-1} ref={dialog}>
        <div className={styles.top}><span><Sparkles size={13}/> AJUDA LENDÁRIA</span><span className={styles.timer} data-urgent={seconds<=7}>{seconds}s</span></div>
        <div className={styles.hero}>
          <div className={styles.orbit} data-speaking={(speaking||ringing)&&!getGamePreference('reducedMotion')}><i/><i/><div className={styles.avatar}><img src="/assets/shop/aids/aid-luna.svg" alt="Símbolo de Luna"/></div></div>
          <div className={styles.eyebrow}>LIGAÇÃO MISTERIOSA · TEMPO EM PAUSA</div><h2>Luna<span>✦</span></h2>
          <p className={styles.status}><b/>{closing?'A desligar…':ringing?'A estabelecer ligação…':recording?'A ouvir-te…':busy?'Luna está a pensar…':speaking?'Luna está a falar':'Ligação estabelecida'}</p>
          <div className={styles.wave} data-active={(speaking||recording||busy)&&!getGamePreference('reducedMotion')}>{Array.from({length:15},(_,i)=><i key={i} style={{'--n':i} as React.CSSProperties}/>)}</div>
        </div>
        <div className={styles.progress}><i style={{width:Math.max(0,seconds/30*100)+'%'}}/></div>
        <div className={styles.transcript} aria-live="polite">
          <div className={styles.caption}><MoonStar size={15}/> LUNA <span>{mode==='ai'?'IA · voz generativa':'MODO LOCAL · voz disponível no dispositivo'}</span></div>
          <p>{reply||'A tua chamada está a ser encaminhada…'}</p>
          {reply&&!speaking&&getGamePreference('voices')&&<button type="button" className={styles.replay} onClick={()=>say(reply,replyAudio.current)} aria-label="Ouvir mensagem novamente"><Volume2 size={15}/> Ouvir</button>}
        </div>
        {error&&<p className={styles.error} role="status">{error}</p>}
        <button type="button" className={styles.ask} disabled={locked} onClick={()=>void send('Luna, podes ajudar-me com a pergunta atual e explicar a resposta?')}><PhoneCall size={17}/> {busy?'Aguarda pela Luna…':'Ler a pergunta à Luna'}</button>
        <form className={styles.form} onSubmit={e=>{e.preventDefault();void send(text)}}>
          <button type="button" aria-label="Gravar pergunta durante cinco segundos" className={styles.mic} disabled={locked} onClick={()=>void record()}><Mic size={20}/></button>
          <input value={text} onChange={e=>setText(e.target.value)} maxLength={500} placeholder="Ou escreve a tua pergunta…" aria-label="Escreve a tua pergunta" disabled={locked}/>
          <button type="submit" disabled={locked||!text.trim()} aria-label="Enviar pergunta">{busy?<Loader2 size={19} className="animate-spin"/>:<Send size={19}/>}</button>
        </form>
        <button type="button" className={styles.hangup} disabled={closing} onClick={close}><PhoneOff size={19}/> {closing?'A terminar…':'Desligar e voltar ao jogo'}</button>
        <div className={styles.note}><ShieldCheck size={13}/> Assistente virtual · Sem chamadas reais · {turns} {turns===1?'intervenção':'intervenções'}</div>
        {session.ai&&<div className={styles.note}>A pergunta enviada é processada pela IA. O microfone só grava quando o ativares.</div>}
      </div>
    </div>,document.body)
}
