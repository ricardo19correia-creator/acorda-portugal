'use client'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Mic, MicOff, PhoneOff, PhoneCall, Send, Volume2, Loader2, ShieldCheck, Signal, MessageCircle, Pause, Headphones, CircleHelp, ChevronDown, ChevronUp } from 'lucide-react'
import { getGamePreference } from '@/lib/game-preferences'
import { LUNA_MAX_TURNS, LUNA_AID_ID, getCallContact, callIdentity, isFounderContact, CALL_QUESTION_SHORTCUT, isVenturaArchive, VENTURA_ARCHIVE_CLIPS, isVenturaArchiveClip, venturaArchiveForIntent, nextVenturaArchive, type VenturaArchiveClip, VENTURA_ARCHIVE_GREETING, VENTURA_ARCHIVE_GOODBYE, type LunaSession } from '@/lib/luna'
import { lunaRequest } from '@/hooks/use-luna-call'
import { activateLunaAudio, playLunaAudio, playLiveAudio, stopLunaAudio, playCallTone, playVenturaArchive, LUNA_CLIPS, type LunaClip } from '@/lib/luna-audio'
import styles from './luna-premium.module.css'
import { ContactPortrait } from './call-directory'

import { beginLiveCapture } from '@/lib/luna-listen'

export function LunaCallModal({session,onClose}:{session:LunaSession;onClose:()=>void|Promise<void>}) {
  const contact=getCallContact(session.contactId)||getCallContact(LUNA_AID_ID)!
  const politicalAid=isVenturaArchive(contact.id)
  const live=Boolean(session.live), voiceInput=Boolean(session.microphone), maxTurns=session.maxTurns||LUNA_MAX_TURNS
  const [muted,setMuted]=useState(false),[voiceActive,setVoiceActive]=useState(false),[heard,setHeard]=useState(''),[captureReady,setCaptureReady]=useState(false)
  const listenAllowed=useRef(false), speakingNow=useRef(false), captureStop=useRef<(()=>void)|null>(null), autoSend=useRef<(audio:string)=>void>(()=>{})
  const [seconds,setSeconds]=useState(Math.max(0,Math.ceil((session.expiresAt-Date.now())/1000)))
  const [ringing,setRinging]=useState(true),[closing,setClosing]=useState(false),[busy,setBusy]=useState(false),[speaking,setSpeaking]=useState(false)
  const [text,setText]=useState(''),[turns,setTurns]=useState(maxTurns)
  const [voiceLoading,setVoiceLoading]=useState(false), playbackGeneration=useRef(0)
  const [reply,setReply]=useState(''),[error,setError]=useState(''),[showCaptions,setShowCaptions]=useState(false),[showText,setShowText]=useState(!voiceInput),[showQuestion,setShowQuestion]=useState(true)
  const replyAudio=useRef<string|undefined>(session.greetingAudio), replyClip=useRef<LunaClip>('hello'), controller=useRef<AbortController|null>(null)
  const alive=useRef(true), closed=useRef(false), working=useRef(false)
  const dialog=useRef<HTMLDivElement|null>(null), focusBefore=useRef<HTMLElement|null>(null)
  const [audioError,setAudioError]=useState('')
  const [archiveChoice,setArchiveChoice]=useState<VenturaArchiveClip>('obrigado-convite')
  const [archiveNow,setArchiveNow]=useState<VenturaArchiveClip|null>(null)
  const archivePlayer=useRef<(id:VenturaArchiveClip,auto?:boolean)=>void>(()=>{})
  const playedArchives=useRef(new Set<VenturaArchiveClip>())

  const endingNow=useRef(false), endingTimer=useRef<ReturnType<typeof setTimeout>|null>(null), playerSpeaking=useRef(false)
  const spokenText=useRef(session.greetingText||contact.greeting)
  const onCloseRef=useRef(onClose);onCloseRef.current=onClose
  const stopVoice=useCallback(()=>{
        playbackGeneration.current++;stopLunaAudio();speakingNow.current=false;setSpeaking(false);setVoiceLoading(false);setArchiveNow(null)
  },[])
  const say=useCallback(async(clip:LunaClip,base64?:string,manual=false,onComplete?:()=>void)=>{
    if(closed.current||!alive.current)return
    const generation=++playbackGeneration.current, caption=spokenText.current
    const valid=()=>alive.current&&!closed.current&&generation===playbackGeneration.current
    if(politicalAid){
      setReply(caption);setAudioError('');setVoiceLoading(false);setSpeaking(false)
      speakingNow.current=false
      onComplete?.()
      return
    }
    setAudioError('');speakingNow.current=true;listenAllowed.current=false;setSpeaking(false);setVoiceLoading(true)
    let completed=false
    const failed=(message:string)=>{if(!valid())return;speakingNow.current=false;setVoiceLoading(false);setSpeaking(false);setReply(caption);setShowCaptions(true);setAudioError(message)}
    try {
      if(manual) await activateLunaAudio()
      if(!valid())return
      const ended=()=>{if(!valid())return;completed=true;speakingNow.current=false;setReply(caption);setVoiceLoading(false);setSpeaking(false);onComplete?.()}
      const started=live?await playLiveAudio(base64||'',ended,contact.id):await playLunaAudio(clip,base64,ended,contact.id)
      if(!valid()||completed)return
      if(started){setReply(caption);setVoiceLoading(false);setSpeaking(true)}
      else failed('A reprodução foi interrompida. Toca em Ouvir ou lê a resposta.')
    } catch {
      failed('Som bloqueado. Toca em Ouvir para retomar o áudio.')
    }
  },[contact.id,live,politicalAid])
  const finalize=useCallback(()=>{
    if(closed.current)return
    closed.current=true;endingNow.current=true;setClosing(true)
    if(endingTimer.current)clearTimeout(endingTimer.current)
    controller.current?.abort();captureStop.current?.();captureStop.current=null;session.microphone?.getTracks().forEach(t=>t.stop());stopVoice();if(getGamePreference('sfx'))playCallTone('end');void onCloseRef.current()
  },[stopVoice,session.microphone])
  const stopInput=useCallback(()=>{
    listenAllowed.current=false;captureStop.current?.();captureStop.current=null;session.microphone?.getTracks().forEach(t=>t.stop())
  },[session.microphone])
  const close=useCallback(()=>{
    if(closed.current||endingNow.current)return
    const remaining=session.expiresAt-Date.now()
    if(remaining<=0){finalize();return}
    endingNow.current=true;setClosing(true);setRinging(false);setBusy(false);controller.current?.abort();stopInput();stopVoice()
    const farewell=politicalAid?VENTURA_ARCHIVE_GOODBYE:session.farewellText||contact.recordedGoodbye
    spokenText.current=farewell;setHeard('');setError('')
    endingTimer.current=setTimeout(finalize,Math.min(remaining,politicalAid?700:5500))
    if(politicalAid){setReply(farewell);return}
    if(live&&!session.farewellAudio){endingTimer.current&&clearTimeout(endingTimer.current);endingTimer.current=setTimeout(finalize,Math.min(remaining,1800));return}
    void say('bye',session.farewellAudio,false,finalize)
  },[contact.recordedGoodbye,finalize,live,politicalAid,say,session.expiresAt,session.farewellAudio,session.farewellText,stopInput,stopVoice])
  useEffect(()=>{
    alive.current=true
    focusBefore.current=document.activeElement as HTMLElement;dialog.current?.focus()
    const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')close();if(e.key==='Tab'&&dialog.current){const items=Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled])'));if(!items.length){e.preventDefault();return}if(e.shiftKey && (document.activeElement===items[0] || document.activeElement===dialog.current)){e.preventDefault();items.at(-1)?.focus()}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0]?.focus()}}}
    window.addEventListener('keydown',onKey)
    const previous=document.body.style.overflow;document.body.style.overflow='hidden'
    const stopRing=getGamePreference('sfx')?playCallTone('ring'):()=>{}
    const ring=setTimeout(()=>{if(!alive.current||closed.current||endingNow.current)return;stopRing();if(getGamePreference('sfx'))playCallTone('connect');setRinging(false);spokenText.current=politicalAid?VENTURA_ARCHIVE_GREETING:session.greetingText||contact.greeting;void say('hello',session.greetingAudio,false);if(politicalAid)archivePlayer.current(venturaArchiveForIntent('greeting',new Date().getHours()<12)!,true)},live?920:1150)
    const tick=setInterval(()=>{const n=Math.max(0,Math.ceil((session.expiresAt-Date.now())/1000));setSeconds(n);if(n===0)finalize();else if(n<=3&&!working.current&&!speakingNow.current&&!playerSpeaking.current&&!endingNow.current)close()},150)
    return ()=>{alive.current=false;clearInterval(tick);clearTimeout(ring);stopRing();controller.current?.abort();if(endingTimer.current)clearTimeout(endingTimer.current);stopLunaAudio();window.removeEventListener('keydown',onKey);document.body.style.overflow=previous;focusBefore.current?.focus()}
  },[session.expiresAt,say,close,finalize,contact.greeting,session.greetingAudio,session.greetingText,live,politicalAid])
  listenAllowed.current=live&&captureReady&&!muted&&!ringing&&!busy&&!speaking&&!voiceLoading&&(!audioError||politicalAid)&&!closing&&!endingNow.current&&turns>0&&seconds>3
  useEffect(()=>{
    if(!live||!session.microphone)return
    let cancelled=false
    const stream=session.microphone
    void beginLiveCapture(stream,()=>listenAllowed.current&&!working.current&&!speakingNow.current&&!closed.current,active=>{playerSpeaking.current=active;if(!cancelled)setVoiceActive(active)},audio=>autoSend.current(audio)).then(stop=>{
      if(cancelled||endingNow.current||closed.current)stop();else{captureStop.current=stop;setCaptureReady(true)}
    }).catch(()=>{if(!cancelled&&!endingNow.current){setShowText(true);setError('O microfone não está disponível. Podes escrever e ouvir a resposta.')}})
    return ()=>{cancelled=true;captureStop.current?.();captureStop.current=null}
  },[live,session.microphone])
  useEffect(()=>{session.microphone?.getAudioTracks().forEach(t=>{t.enabled=!muted})},[muted,session.microphone])
  async function send(input:string, recorded?:string){
    if(working.current || closed.current || endingNow.current || turns<=0 || (!input.trim()&&!recorded))return
    working.current=true;listenAllowed.current=false;setBusy(true);setError('');stopVoice();setText('')
    controller.current=new AbortController()
    const requestTimer=setTimeout(()=>controller.current?.abort(),10000)
    try {
      const data=await lunaRequest({action:live?'live-turn':'turn',callId:session.callId,text:input,audio:recorded},controller.current.signal)
      if(!alive.current||closed.current||endingNow.current)return
      replyAudio.current=data.audio||undefined;replyClip.current=LUNA_CLIPS.includes(data.voiceClip)?data.voiceClip:'hello';setHeard(data.heard||input);spokenText.current=data.text;setTurns(data.finished?0:data.turnsLeft)
      if(politicalAid){
        setReply(data.text)
        if(isVenturaArchiveClip(data.archiveClip))archivePlayer.current(data.archiveClip,true)
        if(data.finished){
          endingNow.current=true;setClosing(true);stopInput()
          endingTimer.current=setTimeout(finalize,Math.max(1,Math.min(4000,session.expiresAt-Date.now())))
        }
        return
      }
      if(data.finished&&live){
        endingNow.current=true;setClosing(true);stopInput()
        endingTimer.current=setTimeout(finalize,Math.max(1,Math.min(12000,session.expiresAt-Date.now())))
        void say(replyClip.current,data.audio,false,finalize)
      }else if(data.finished){
        void say(replyClip.current,data.audio,false,close)
      }else void say(replyClip.current,data.audio)
    }catch(e){if(alive.current&&!closed.current&&!endingNow.current){if(!politicalAid)setShowCaptions(true);setError(e instanceof Error&&e.name!=='AbortError'?e.message:'Não foi possível obter a pista. Toca novamente em Pedir ajuda.')}}
    finally{clearTimeout(requestTimer);working.current=false;if(alive.current)setBusy(false)}
  }
  autoSend.current=audio=>{if(listenAllowed.current&&!speakingNow.current)void send('',audio)}
  if(typeof document==='undefined')return null
  const locked=ringing||closing||busy||speaking||voiceLoading||turns<=0||seconds<=0
  const state=closing?'A terminar a chamada…':ringing?'A chamar…':voiceActive?'A ouvir-te…':busy?'A responder…':voiceLoading?'A preparar áudio…':speaking?'A falar contigo':live?(turns<=0?'Fim da conversa':muted?'Microfone silenciado':audioError?'Som bloqueado':!voiceInput?'Escreve a tua pergunta':captureReady?'Fala, estou a ouvir.':'A ligar o microfone…') : audioError?'Som indisponível · toca em Ouvir':'Na linha'
  const motionOff=getGamePreference('reducedMotion')
  const callState=closing?'ending':ringing?'connecting':busy?'thinking':speaking?'speaking':voiceActive?'listening':'connected'
  const askQuestion=()=>void send(CALL_QUESTION_SHORTCUT)
  const playArchive=async(id:VenturaArchiveClip=archiveChoice,auto=false)=>{
    if(!auto&&speaking){stopVoice();return}
    if(!auto&&(ringing||closing||busy||voiceLoading||voiceActive))return
    if(auto&&(closed.current||endingNow.current||session.expiresAt-Date.now()<1200))return
    setArchiveChoice(id)

    const generation=++playbackGeneration.current
    setAudioError('');setVoiceLoading(true);listenAllowed.current=false;speakingNow.current=true
    const valid=()=>alive.current&&!closed.current&&generation===playbackGeneration.current
    const done=()=>{if(valid()){speakingNow.current=false;setSpeaking(false);setVoiceLoading(false);setArchiveNow(null)}}
    try{const playing=await playVenturaArchive(id,done);if(valid()&&playing){playedArchives.current.add(id);setArchiveNow(id);setVoiceLoading(false);setSpeaking(true)}else done()}
    catch{if(valid()){done();setAudioError('Não foi possível reproduzir o excerto. Podes repetir o áudio ou ativar as legendas.')}}
  }
  archivePlayer.current=(id,auto)=>{
    const selected=auto?nextVenturaArchive(id,playedArchives.current):id
    if(selected)void playArchive(selected,auto)
  }
  const duration=session.duration||30
  const elapsed=Math.max(0,duration-seconds)
  const clock=(n:number)=>`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`
  return createPortal(
    <div className={styles.overlay}>
      <div className={styles.card} role="dialog" aria-modal="true" aria-label={'Chamada de ajuda — '+contact.name} tabIndex={-1} ref={dialog} style={{'--contact':contact.accent} as CSSProperties} data-call-state={callState} data-motion-off={motionOff} data-call-design="linha-nacional-v9" data-founder={isFounderContact(contact)}>
        <header className={styles.top}>
          <span className={styles.brand}><PhoneCall size={17}/> <span>ACORDA <b>PORTUGAL</b></span></span>
          <span className={styles.line}><Signal size={15}/>{politicalAid?'Excerto de arquivo':live?'Linha IA':'Voz sintética gravada'}</span>
        </header>
        <div className={styles.callLayout}>
          <section className={styles.callFace} aria-label="Contacto ativo">
            <div className={styles.heroBackdrop} aria-hidden="true"><ContactPortrait contact={contact} eager/></div>
            <span className={styles.callType}>{ringing?'CHAMADA A SAIR':closing?'A DESLIGAR':'CHAMADA DE AJUDA'}</span>
            <div className={styles.portrait}><ContactPortrait contact={contact} eager/><span className={styles.portraitDot}><PhoneCall size={14}/></span></div>
            <h2>{contact.name}</h2><p className={styles.specialty}>{contact.specialty}</p>
            <span className={styles.identity}>{callIdentity(contact)}</span>
            <div className={styles.callClock} role="status"><span className={styles.connectionDot}/>{ringing?'A chamar…':clock(elapsed)}</div>
            <div className={styles.signalPanel} aria-live="polite"><div className={styles.wave} aria-hidden="true" data-active={speaking||voiceActive}>{Array.from({length:15},(_,i)=><i key={i} style={{'--n':i} as CSSProperties}/>)}</div><span>{state}</span></div>
            <div className={styles.timeRemaining} data-urgent={seconds<=7}><span>Tempo disponível</span><strong>{clock(seconds)}</strong><div><i style={{width:Math.min(100,Math.max(0,seconds/duration*100))+'%'}}/></div></div>
          </section>
          <section className={styles.details} aria-label="Pergunta e conversa">
            <div className={styles.question}>
              <button type="button" className={styles.questionHeader} aria-expanded={showQuestion} onClick={()=>setShowQuestion(v=>!v)}><CircleHelp size={18}/><span><b>Pergunta em jogo</b><small>Partilhada com o contacto</small></span>{showQuestion?<ChevronUp size={18}/>:<ChevronDown size={18}/>}</button>
              {showQuestion&&<div className={styles.questionBody}><h3>{session.question.question}</h3><div className={styles.options}>{session.question.options.map(o=><div key={o.key} className={styles.option}><b>{o.key}</b><span>{o.text}</span></div>)}</div></div>}
              <button type="button" className={styles.shareQuestion} disabled={locked||voiceActive} onClick={askQuestion}><PhoneCall size={17}/>{politicalAid||live?'Pedir ajuda com a pergunta':'Ouvir pista gravada'}</button>
            </div>
            {politicalAid&&showCaptions&&archiveNow&&<p role="status">{archiveNow.startsWith('letra-')?'Letra selecionada pelo jogo · excerto de arquivo: ':'Gravação de arquivo: '}«{VENTURA_ARCHIVE_CLIPS[archiveNow].caption}»</p>}
            {politicalAid&&showCaptions&&<div className={styles.transcript}>
              <label className={styles.captionTitle} htmlFor="ventura-archive-choice">Gravações originais</label>
              <select id="ventura-archive-choice" value={archiveChoice} onChange={event=>{if(isVenturaArchiveClip(event.target.value))setArchiveChoice(event.target.value)}} disabled={ringing||closing||busy||voiceLoading||speaking} className={styles.archiveSelect}>
                {Object.entries(VENTURA_ARCHIVE_CLIPS).map(([id,clip])=><option key={id} value={id}>{clip.caption}</option>)}
              </select>
              {VENTURA_ARCHIVE_CLIPS[archiveChoice].source&&<a href={VENTURA_ARCHIVE_CLIPS[archiveChoice].source} target="_blank" rel="noopener noreferrer">Fonte da gravação · {VENTURA_ARCHIVE_CLIPS[archiveChoice].time}</a>}
            </div>}
            {showCaptions&&<div className={styles.transcript} aria-live="polite"><span className={styles.captionTitle}>Legendas da chamada</span>{live&&heard&&<p className={styles.heard}><b>Tu</b> {heard}</p>}<p><b>{politicalAid?'Jogo':contact.name}</b> {reply||'A estabelecer ligação…'}</p></div>}
            {showText&&live&&<form className={styles.form} onSubmit={e=>{e.preventDefault();void send(text)}}><input value={text} onChange={e=>setText(e.target.value)} maxLength={500} placeholder="Escreve a tua pergunta…" aria-label="Escreve a tua pergunta" disabled={locked||voiceActive}/><button type="submit" disabled={locked||voiceActive||!text.trim()} aria-label="Enviar pergunta">{busy?<Loader2 size={20} className={styles.spin}/>:<Send size={20}/>}</button></form>}
            {(audioError||error)&&<p className={styles.error} role="status">{audioError||error}</p>}
          </section>
        </div>
        <footer className={styles.callFooter}>
          <div className={styles.callMeta}><span><ShieldCheck size={14}/> Partida em pausa</span><span>{turns} {turns===1?'intervenção':'intervenções'} restante{turns===1?'':'s'}</span></div>
          <div className={styles.controls}>
            {voiceInput&&live?<button type="button" className={styles.control} disabled={closing||ringing||!captureReady||turns<=0} aria-pressed={muted} onClick={()=>setMuted(m=>!m)}><span>{muted?<MicOff size={23}/>:<Mic size={23}/>}</span><small>{muted?'Ativar mic.':'Silenciar'}</small></button>:<button type="button" className={styles.control} disabled={locked} onClick={askQuestion}><span><Headphones size={23}/></span><small>Ouvir pista</small></button>}
            {politicalAid?<button type="button" className={styles.control} disabled={ringing||closing||busy||voiceLoading||voiceActive} onClick={()=>void playArchive()}><span>{speaking?<Pause size={23}/>:<Volume2 size={23}/>}</span><small>{speaking?'Interromper':'Ouvir excerto'}</small></button>:
<button type="button" className={styles.control} disabled={ringing||closing||busy||voiceLoading||voiceActive||!reply} onClick={()=>speaking?stopVoice():void say(replyClip.current,replyAudio.current,true)}><span>{speaking?<Pause size={23}/>:<Volume2 size={23}/>}</span><small>{speaking?'Interromper':'Ouvir'}</small></button>}
            <button type="button" className={styles.control} aria-pressed={showCaptions} onClick={()=>setShowCaptions(v=>!v)}><span><MessageCircle size={23}/></span><small>Legendas</small></button>
            {live&&voiceInput&&<button type="button" className={styles.control} aria-pressed={showText} onClick={()=>setShowText(v=>!v)}><span><Send size={22}/></span><small>Escrever</small></button>}
            <button type="button" className={`${styles.control} ${styles.hangup}`} onClick={closing?finalize:close} aria-label="Desligar e voltar ao jogo"><span><PhoneOff size={26}/></span><small>{closing?'Terminar já':'Desligar'}</small></button>
          </div>
          <p className={styles.disclosure}>{politicalAid?'Excerto original de arquivo, gravado fora do jogo. A letra é selecionada pelo jogo, não pelo Ventura. Não é uma chamada real.':contact.caricature?'Personagem IA não oficial · Não é a pessoa real nem a sua voz.':'Avatar IA oficial do fundador · voz sintética.'}{live&&voiceInput?' O microfone é processado pela IA.':''}</p>
        </footer>
      </div>
    </div>,document.body)
}
