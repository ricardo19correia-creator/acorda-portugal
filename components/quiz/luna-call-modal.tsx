'use client'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Mic, MicOff, PhoneOff, PhoneCall, Send, Volume2, Loader2, ShieldCheck, Signal, Radio, AudioLines, Clock3, Sparkles, Pause, Headphones, MessageCircle, CircleHelp } from 'lucide-react'
import { getGamePreference } from '@/lib/game-preferences'
import { LUNA_MAX_TURNS, LUNA_AID_ID, getCallContact, callIdentity, type LunaSession } from '@/lib/luna'
import { lunaRequest } from '@/hooks/use-luna-call'
import { activateLunaAudio, playLunaAudio, playLiveAudio, stopLunaAudio, type LunaClip } from '@/lib/luna-audio'
import styles from './luna-premium.module.css'
import { ContactPortrait } from './call-directory'

import { wavFrom, beginLiveCapture } from '@/lib/luna-listen'

export function LunaCallModal({session,onClose}:{session:LunaSession;onClose:()=>void|Promise<void>}) {
  const contact=getCallContact(session.contactId)||getCallContact(LUNA_AID_ID)!
  const live=Boolean(session.live), voiceInput=Boolean(session.microphone), maxTurns=session.maxTurns||LUNA_MAX_TURNS
  const [muted,setMuted]=useState(false),[voiceActive,setVoiceActive]=useState(false),[heard,setHeard]=useState(''),[captureReady,setCaptureReady]=useState(false)
  const listenAllowed=useRef(false), speakingNow=useRef(false), captureStop=useRef<(()=>void)|null>(null), autoSend=useRef<(audio:string)=>void>(()=>{})
  const [seconds,setSeconds]=useState(Math.max(0,Math.ceil((session.expiresAt-Date.now())/1000)))
  const [ringing,setRinging]=useState(true),[closing,setClosing]=useState(false),[busy,setBusy]=useState(false),[speaking,setSpeaking]=useState(false)
  const [recording,setRecording]=useState(false),[text,setText]=useState(''),[turns,setTurns]=useState(maxTurns)
  const [reply,setReply]=useState(''),[error,setError]=useState(''),[mode,setMode]=useState(session.ai?'ai':'local')
  const replyAudio=useRef<string|undefined>(session.greetingAudio), replyClip=useRef<LunaClip>('hello'), controller=useRef<AbortController|null>(null), rec=useRef<(()=>void)|null>(null)
  const alive=useRef(true), closed=useRef(false), working=useRef(false), recordingNow=useRef(false)
  const dialog=useRef<HTMLDivElement|null>(null), focusBefore=useRef<HTMLElement|null>(null)
  const [audioError,setAudioError]=useState('')
  const stopVoice=useCallback(()=>{
    stopLunaAudio();speakingNow.current=false;setSpeaking(false)
  },[])
  const say=useCallback(async(clip:LunaClip,base64?:string,manual=false)=>{
    if(closed.current||!alive.current)return
    setAudioError('');speakingNow.current=true;listenAllowed.current=false;setSpeaking(true)
    try {
      if(manual) await activateLunaAudio()
      if(closed.current||!alive.current)return
      const ended=()=>{speakingNow.current=false;if(alive.current)setSpeaking(false)}
      const started=live?await playLiveAudio(base64||'',ended):await playLunaAudio(clip,base64,ended,contact.id)
      if(!started)ended()
    } catch {
      if(alive.current&&!closed.current){speakingNow.current=false;setSpeaking(false);setAudioError('Som bloqueado. Toca em Ouvir para retomar o áudio.')}
    }
  },[contact.id,live])
  const close=useCallback(()=>{
    if(closed.current)return
    closed.current=true;setClosing(true);controller.current?.abort();rec.current?.();captureStop.current?.();captureStop.current=null;session.microphone?.getTracks().forEach(t=>t.stop());stopVoice();void onClose()
  },[onClose,stopVoice,session.microphone])
  useEffect(()=>{
    alive.current=true
    focusBefore.current=document.activeElement as HTMLElement;dialog.current?.focus()
    const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')close();if(e.key==='Tab'&&dialog.current){const items=Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled])'));if(!items.length){e.preventDefault();return}if(e.shiftKey && (document.activeElement===items[0] || document.activeElement===dialog.current)){e.preventDefault();items.at(-1)?.focus()}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0]?.focus()}}}
    window.addEventListener('keydown',onKey)
    const previous=document.body.style.overflow;document.body.style.overflow='hidden'
    let ringAudio:AudioContext|undefined
    if(getGamePreference('sfx')){
      try {ringAudio=new AudioContext();const a=ringAudio.createOscillator(),gain=ringAudio.createGain();a.type='sine';a.frequency.value=425;gain.gain.setValueAtTime(.035,ringAudio.currentTime);gain.gain.setValueAtTime(0,ringAudio.currentTime+.28);if(!live){gain.gain.setValueAtTime(.035,ringAudio.currentTime+.55);gain.gain.setValueAtTime(0,ringAudio.currentTime+.91);}a.connect(gain);gain.connect(ringAudio.destination);a.start();a.stop(ringAudio.currentTime+(live?.3:.95));void ringAudio.resume().catch(()=>{})} catch {}
    }
    const ring=setTimeout(()=>{if(!alive.current||closed.current)return;setRinging(false);setReply(session.greetingText||contact.greeting);void say('hello',session.greetingAudio)},live?350:1100)
    const tick=setInterval(()=>{const n=Math.max(0,Math.ceil((session.expiresAt-Date.now())/1000));setSeconds(n);if(n===0)close()},150)
    return ()=>{alive.current=false;clearInterval(tick);clearTimeout(ring);if(ringAudio)void ringAudio.close().catch(()=>{});controller.current?.abort();rec.current?.();stopLunaAudio();window.removeEventListener('keydown',onKey);document.body.style.overflow=previous;focusBefore.current?.focus()}
  },[session.expiresAt,say,close,contact.greeting,session.greetingAudio,session.greetingText,live])
  listenAllowed.current=live&&captureReady&&!muted&&!ringing&&!busy&&!speaking&&!audioError&&!closing&&turns>0&&seconds>3
  useEffect(()=>{
    if(!live||!session.microphone)return
    let cancelled=false
    const stream=session.microphone
    void beginLiveCapture(stream,()=>listenAllowed.current&&!working.current&&!speakingNow.current&&!closed.current,active=>{if(!cancelled)setVoiceActive(active)},audio=>autoSend.current(audio)).then(stop=>{
      if(cancelled)stop();else{captureStop.current=stop;setCaptureReady(true)}
    }).catch(()=>{if(!cancelled)setError('Não foi possível iniciar o microfone. Podes escrever ou voltar a ligar.')})
    return ()=>{cancelled=true;captureStop.current?.();captureStop.current=null}
  },[live,session.microphone])
  useEffect(()=>{session.microphone?.getAudioTracks().forEach(t=>{t.enabled=!muted})},[muted,session.microphone])
  async function send(input:string, recorded?:string){
    if(working.current || closed.current || turns<=0 || (!input.trim()&&!recorded))return
    working.current=true;listenAllowed.current=false;setBusy(true);setError('');stopVoice();setText('')
    controller.current=new AbortController()
    try {
      const data=await lunaRequest({action:live?'live-turn':'turn',callId:session.callId,text:input,audio:recorded},controller.current.signal)
      if(!alive.current||closed.current)return
      replyAudio.current=data.audio || undefined;replyClip.current=['a','b','c','d'].includes(data.voiceClip)?data.voiceClip:'hello';setHeard(data.heard||input);setReply(data.text);setTurns(data.turnsLeft);setMode(data.mode);void say(replyClip.current,data.audio)
    }catch(e){if(alive.current&&!closed.current)setError(e instanceof Error?e.message:'A ligação falhou. Tenta novamente.')}
    finally{working.current=false;if(alive.current)setBusy(false)}
  }
  autoSend.current=audio=>{if(listenAllowed.current&&!speakingNow.current)void send('',audio)}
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
  const locked=ringing||closing||busy||recording||(live&&speaking)||turns<=0||seconds<=0
  const state=closing?'A desligar':ringing?'A estabelecer ligação':(recording||voiceActive)?'A ouvir-te':busy?'A pensar na resposta':speaking?'A falar':live?(turns<=0?'Fim das intervenções':muted?'Microfone desligado':audioError?'Som bloqueado':!voiceInput?'Escreve · resposta por voz':captureReady?'À escuta · fala naturalmente':'A preparar microfone'):'Na linha'
  const motionOff=getGamePreference('reducedMotion')
  const callState=closing?'ending':ringing?'connecting':busy?'thinking':speaking?'speaking':(recording||voiceActive)?'listening':'connected'
  const askQuestion=()=>void send('Ajuda-me com a pergunta atual. Qual das quatro opções escolherias e porquê?')
  const duration=session.duration||30
  return createPortal(
    <div className={styles.overlay}>
      <div className={styles.card} role="dialog" aria-modal="true" aria-label={'Linha Nacional — '+contact.name} tabIndex={-1} ref={dialog} style={{'--contact':contact.accent} as CSSProperties} data-call-state={callState} data-motion-off={motionOff} data-call-design="linha-nacional-v4">
        <header className={styles.top}>
          <div className={styles.brand}><div className={styles.brandIcon}><Radio size={20}/></div><div><span className={styles.eyebrow}>ACORDA PORTUGAL</span><h2>Linha Nacional <span>LIVE</span></h2></div></div>
          <div className={styles.timer} data-urgent={seconds<=7}><Clock3 size={15}/><strong>{String(seconds).padStart(2,'0')}</strong><span>SEG</span></div>
        </header>
        <div className={styles.progress} data-urgent={seconds<=7}><i style={{width:Math.min(100,Math.max(0,seconds/duration*100))+'%'}}/></div>
        <div className={styles.callLayout}>
          <div className={styles.callContext}>
            <section className={styles.hero} aria-label="Contacto ativo">
              <div className={styles.orbit} aria-hidden="true"><i/><i/><i/></div>
              <div className={styles.portrait}><ContactPortrait contact={contact}/><span className={styles.portraitDot}/></div>
              <div className={styles.heroText}><div className={styles.channel}><Signal size={12}/>{ringing?'A ESTABELECER LIGAÇÃO':live?'EM DIRETO':'CANAL DE ÁUDIO'}</div><h3>{contact.name}</h3><span>{contact.specialty}</span><small>{callIdentity(contact).toUpperCase()} · PT-PT</small></div>
              <div className={styles.heroNumber} aria-hidden="true">01</div>
            </section>
            <div className={styles.signalPanel} role="status"><div className={styles.status}><b/>{state}</div><div className={styles.wave} aria-hidden="true" data-active={speaking||recording||voiceActive||busy||ringing}>{Array.from({length:21},(_,i)=><i key={i} style={{'--n':i} as CSSProperties}/>)}</div></div>
            <section className={styles.question} aria-label="Pergunta atual do jogo">
              <div className={styles.sectionLabel}><CircleHelp size={15}/><span>PERGUNTA EM JOGO</span><small>EM PARTILHA</small></div>
              <h3>{session.question.question}</h3>
              <div className={styles.options}>{session.question.options.map(o=><div key={o.key} className={styles.option}><b>{o.key}</b><span>{o.text}</span></div>)}</div>
              <button type="button" className={styles.shareQuestion} disabled={locked||voiceActive} onClick={askQuestion}><Sparkles size={15}/> Pedir ajuda com esta pergunta <span aria-hidden="true">↗</span></button>
            </section>
          </div>
          <section className={styles.conversation} aria-label="Conversa com o contacto">
            <div className={styles.sectionLabel}><AudioLines size={17}/><span>{live?'CONVERSA EM DIRETO':'PISTA DE ÁUDIO'}</span><small>{maxTurns-turns}/{maxTurns} {live?'respostas':'pistas'}</small></div>
            {live&&heard&&<div className={styles.heard}><span><MessageCircle size={12}/> TU</span><p>{heard}</p></div>}
            <div className={styles.transcript} aria-live="polite">
              <div className={styles.caption}><span>{contact.name}</span><small>{live||mode==='ai'?'VOZ IA':'PISTA EM ÁUDIO'}</small></div>
              <p>{reply||'A tua chamada está a ser encaminhada…'}</p>
              {reply&&<div className={styles.transcriptActions}>{speaking?<button type="button" className={styles.replay} onClick={stopVoice}><Pause size={13}/> Interromper</button>:<button type="button" className={styles.replay} disabled={busy||closing||voiceActive} onClick={()=>void say(replyClip.current,replyAudio.current,true)} aria-label="Ouvir mensagem novamente"><Volume2 size={14}/> Ouvir novamente</button>}</div>}
            </div>
            {audioError&&<p className={styles.error} role="status">{audioError}</p>}
            {error&&<p className={styles.error} role="status">{error}</p>}
            {live&&voiceInput?<button type="button" className={styles.micControl} disabled={closing||ringing||turns<=0||!captureReady} aria-pressed={!muted} onClick={()=>setMuted(m=>!m)}><span className={styles.micDisc}>{muted?<MicOff size={20}/>:<Mic size={20}/>}</span><span><b>{muted?'Microfone em silêncio':speaking?contact.name+' está a falar…':busy?'A preparar resposta…':voiceActive?'Estou a ouvir-te…':'Fala naturalmente'}</b><small>{muted?'Toca para ativar':'Toca para silenciar'}</small></span><i/></button>:<button type="button" className={styles.micControl} disabled={locked} onClick={live?askQuestion:()=>void record()}><span className={styles.micDisc}>{live?<Headphones size={20}/>:<Mic size={20}/>}</span><span><b>{live?'Ouvir a resposta por voz':'Gravar pergunta'}</b><small>{live?'Envia a pergunta sem microfone':'Fala durante cinco segundos'}</small></span><i/></button>}
            <form className={styles.form} onSubmit={e=>{e.preventDefault();void send(text)}}>
              <input value={text} onChange={e=>setText(e.target.value)} maxLength={500} placeholder="Ou escreve aqui…" aria-label="Escreve a tua pergunta" disabled={locked||voiceActive}/>
              <button type="submit" disabled={locked||voiceActive||!text.trim()} aria-label="Enviar pergunta">{busy?<Loader2 size={19} className={styles.spin}/>:<Send size={19}/>}</button>
            </form>
            <footer className={styles.callFooter}><div className={styles.note}><ShieldCheck size={19}/><span><b>Partida em pausa</b><small>{turns} {turns===1?'intervenção restante':'intervenções restantes'}</small></span></div><button type="button" className={styles.hangup} disabled={closing} onClick={close} aria-label="Desligar e voltar ao jogo"><PhoneOff size={19}/>{closing?'A terminar…':'Desligar'}</button></footer>
            <p className={styles.disclosure}>{contact.caricature ? "Caricatura IA não oficial; não é a pessoa real nem a sua voz." : "Personagem virtual fictícia, não uma pessoa real."}{live?(voiceInput?' A voz é enviada à IA para gerar respostas.':' O texto é enviado à IA para gerar voz.'):session.ai?' A pergunta é processada por IA.':''}</p>
          </section>
        </div>
      </div>
    </div>,document.body)
}
