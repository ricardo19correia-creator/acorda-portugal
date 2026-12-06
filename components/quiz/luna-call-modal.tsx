'use client'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Mic, PhoneOff, PhoneCall, Send, Volume2, Loader2, ShieldCheck, Signal, Radio, AudioLines, Clock3 } from 'lucide-react'
import { getGamePreference } from '@/lib/game-preferences'
import { LUNA_MAX_TURNS, LUNA_AID_ID, getCallContact, type LunaSession } from '@/lib/luna'
import { lunaRequest } from '@/hooks/use-luna-call'
import { activateLunaAudio, playLunaAudio, stopLunaAudio, type LunaClip } from '@/lib/luna-audio'
import styles from './luna-call.module.css'
import { ContactPortrait } from './call-directory'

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
  const contact=getCallContact(session.contactId)||getCallContact(LUNA_AID_ID)!
  const [seconds,setSeconds]=useState(Math.max(0,Math.ceil((session.expiresAt-Date.now())/1000)))
  const [ringing,setRinging]=useState(true),[closing,setClosing]=useState(false),[busy,setBusy]=useState(false),[speaking,setSpeaking]=useState(false)
  const [recording,setRecording]=useState(false),[text,setText]=useState(''),[turns,setTurns]=useState(LUNA_MAX_TURNS)
  const [reply,setReply]=useState(''),[error,setError]=useState(''),[mode,setMode]=useState(session.ai?'ai':'local')
  const replyAudio=useRef<string|undefined>(undefined), replyClip=useRef<LunaClip>('hello'), controller=useRef<AbortController|null>(null), rec=useRef<(()=>void)|null>(null)
  const alive=useRef(true), closed=useRef(false), working=useRef(false), recordingNow=useRef(false)
  const dialog=useRef<HTMLDivElement|null>(null), focusBefore=useRef<HTMLElement|null>(null)
  const [audioError,setAudioError]=useState('')
  const stopVoice=useCallback(()=>{
    stopLunaAudio();setSpeaking(false)
  },[])
  const say=useCallback(async(clip:LunaClip,base64?:string,manual=false)=>{
    if(closed.current||!alive.current)return
    setAudioError('')
    try {
      if(manual) await activateLunaAudio()
      if(closed.current||!alive.current)return
      const started=await playLunaAudio(clip,base64,()=>{if(alive.current)setSpeaking(false)},contact.id)
      if(started&&alive.current&&!closed.current)setSpeaking(true)
    } catch {
      if(alive.current&&!closed.current){setSpeaking(false);setAudioError('Som bloqueado. Toca em Ouvir para retomar o áudio.')}
    }
  },[contact.id])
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
    const ring=setTimeout(()=>{if(!alive.current||closed.current)return;setRinging(false);setReply(contact.greeting);void say('hello')},1100)
    const tick=setInterval(()=>{const n=Math.max(0,Math.ceil((session.expiresAt-Date.now())/1000));setSeconds(n);if(n===0)close()},150)
    return ()=>{alive.current=false;clearInterval(tick);clearTimeout(ring);if(ringAudio)void ringAudio.close().catch(()=>{});controller.current?.abort();rec.current?.();stopLunaAudio();window.removeEventListener('keydown',onKey);document.body.style.overflow=previous;focusBefore.current?.focus()}
  },[session.expiresAt,say,close,contact.greeting])
  async function send(input:string, recorded?:string){
    if(working.current || closed.current || turns<=0 || (!input.trim()&&!recorded))return
    working.current=true;setBusy(true);setError('');stopVoice();setText('')
    controller.current=new AbortController()
    try {
      const data=await lunaRequest({action:'turn',callId:session.callId,text:input,audio:recorded},controller.current.signal)
      if(!alive.current||closed.current)return
      replyAudio.current=data.audio || undefined;replyClip.current=['a','b','c','d'].includes(data.voiceClip)?data.voiceClip:'hello';setReply(data.text);setTurns(data.turnsLeft);setMode(data.mode);void say(replyClip.current,data.audio)
    }catch(e){if(alive.current&&!closed.current)setError(e instanceof Error?e.message:'A ligação falhou. Tenta novamente.')}
    finally{working.current=false;if(alive.current)setBusy(false)}
  }
  async function record(){
    if(recordingNow.current||working.current||closed.current||turns<=0)return
    setError('');stopVoice()
    if(seconds<7){setError('Restam poucos segundos — usa o botão da pergunta.');return}
    if(!session.ai){
      const Recognition=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition
      if(!Recognition){setError('Reconhecimento de voz não disponível neste dispositivo. Escreve ou envia a pergunta atual.');return}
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
    if(!navigator.mediaDevices?.getUserMedia){setError('Microfone indisponível. Escreve ou envia a pergunta atual.');return}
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
  const state=closing?'A desligar':ringing?'A estabelecer ligação':recording?'A ouvir-te':busy?'A analisar a pergunta':speaking?'A falar':'Na linha'
  return createPortal(
    <div className={styles.overlay}>
      <div className={styles.card} role="dialog" aria-modal="true" aria-label={`Linha Nacional — ${contact.name}`} tabIndex={-1} ref={dialog} style={{'--contact':contact.accent} as CSSProperties} data-call-state={ringing?'connecting':speaking?'speaking':busy?'thinking':recording?'listening':'connected'} data-call-design="linha-nacional-v2">
        <header className={styles.top}><div><span className={styles.network}><Radio size={15}/> LINHA NACIONAL</span><small>CANAL DE AJUDA / {session.callId.slice(0,6).toUpperCase()}</small></div><div className={styles.timer} data-urgent={seconds<=7}><Clock3 size={15}/><strong>{String(seconds).padStart(2,'0')}</strong><span>SEG</span></div></header>
        <div className={styles.progress}><i style={{width:Math.max(0,seconds/30*100)+'%'}}/></div>
        <div className={styles.callLayout}>
          <section className={styles.hero} aria-label="Contacto ativo">
            <div className={styles.portraitPanel}>
              <ContactPortrait contact={contact}/><span className={styles.reticle} aria-hidden="true"/><div className={styles.heroTop}><span><Signal size={12}/> {ringing?'A LIGAR':'CANAL ATIVO'}</span><span>VIRTUAL · PT–PT</span></div>
              <div className={styles.heroText}><span>{contact.title}</span><h2>{contact.name}</h2><small>{contact.specialty}</small></div>
            </div>
            <div className={styles.signalPanel}><div className={styles.status}><b/>{state}</div><div className={styles.wave} data-active={(speaking||recording||busy||ringing)&&!getGamePreference('reducedMotion')}>{Array.from({length:25},(_,i)=><i key={i} style={{'--n':i} as CSSProperties}/>)}</div></div>
          </section>
          <section className={styles.conversation}>
            <div className={styles.conversationLabel}><span><AudioLines size={17}/> CONVERSA EM DIRETO</span><b>{LUNA_MAX_TURNS-turns}/{LUNA_MAX_TURNS} pistas</b></div>
            <div className={styles.transcript} aria-live="polite">
              <div className={styles.caption}><span>{contact.name}</span><small>{mode==='ai'?'VOZ IA':'PISTA EM ÁUDIO'}</small></div>
              <p>{reply||'A tua chamada está a ser encaminhada…'}</p>
              {reply&&<button type="button" className={styles.replay} disabled={speaking||busy||closing} onClick={()=>void say(replyClip.current,replyAudio.current,true)} aria-label="Ouvir mensagem novamente"><Volume2 size={15}/> {speaking?'A reproduzir…':'Ouvir novamente'}</button>}
            </div>
            {audioError&&<p className={styles.error} role="status">{audioError}</p>}
            {error&&<p className={styles.error} role="status">{error}</p>}
            <button type="button" className={styles.ask} disabled={locked} onClick={()=>void send(`${contact.name}, podes ajudar-me com a pergunta atual e explicar a resposta?`)}><PhoneCall size={17}/> {busy?'A analisar…':'Enviar pergunta do jogo'}</button>
            <form className={styles.form} onSubmit={e=>{e.preventDefault();void send(text)}}>
              <button type="button" aria-label="Gravar pergunta durante cinco segundos" className={styles.mic} disabled={locked} onClick={()=>void record()}><Mic size={20}/></button>
              <input value={text} onChange={e=>setText(e.target.value)} maxLength={500} placeholder="Ou escreve a tua pergunta…" aria-label="Escreve a tua pergunta" disabled={locked}/>
              <button type="submit" disabled={locked||!text.trim()} aria-label="Enviar pergunta">{busy?<Loader2 size={19} className="animate-spin"/>:<Send size={19}/>}</button>
            </form>
            <footer className={styles.callFooter}><div className={styles.note}><ShieldCheck size={15}/><span>Tempo em pausa<br/><b>{turns} {turns===1?'intervenção':'intervenções'}</b></span></div><button type="button" className={styles.hangup} disabled={closing} onClick={close} aria-label="Desligar e voltar ao jogo"><PhoneOff size={19}/>{closing?'A terminar…':'Desligar'}</button></footer>
            <p className={styles.disclosure}>Personagem virtual fictícia · Não é uma pessoa real.{session.ai?' A voz/pergunta é processada por IA.':''}</p>
          </section>
        </div>
      </div>
    </div>,document.body)
}
