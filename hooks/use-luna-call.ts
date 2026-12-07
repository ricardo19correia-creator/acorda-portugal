'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import { auth, db } from '@/lib/firebase'
import { collection, onSnapshot } from 'firebase/firestore'
import { Capacitor } from '@capacitor/core'
import { LUNA_AID_ID, CALL_CONTACTS, getCallContact, normalizeLunaQuestion, previewLunaQuestion, type CallStocks, type LunaSession } from '@/lib/luna'
import { prepareLunaAudio, activateLunaAudio, prepareLiveAudio } from '@/lib/luna-audio'

export async function lunaRequest(body?: object, signal?:AbortSignal) {
  const token=await auth.currentUser?.getIdToken()
  if (!token) throw new Error('Inicia sessão para usar a Linha Nacional.')
  const response=await fetch('/api/luna/call',{
    method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal,
    headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})
  })
  const data=await response.json()
  if (!response.ok) throw new Error(data.message || 'Ligação indisponível.')
  return data
}

function normalizeStocks(data:any):CallStocks {
  return Object.fromEntries(CALL_CONTACTS.map(c=>{
    const n=Number(data?.stocks?.[c.id] ?? (c.id===LUNA_AID_ID ? data?.stock : 0))
    return [c.id,Number.isSafeInteger(n)&&n>0?n:0]
  }))
}
export function useLunaCall(uid:string|undefined,mode:'solo'|'duel',matchId:string|undefined,index:number,question:any,canSelect=true) {
  const [stocks,setStocks]=useState<CallStocks>({}), [session,setSession]=useState<LunaSession|null>(null)
  const [pending,setPending]=useState(false), [used,setUsed]=useState(false), [error,setError]=useState('')
  const [chooser,setChooser]=useState(false), [openingId,setOpeningId]=useState<string|null>(null)
  const active=useRef<LunaSession|null>(null), busy=useRef(false), refreshGeneration=useRef(0)
  const scopeKey=`${uid || ''}:${matchId || ''}`
  const current=useRef({scopeKey,index,canSelect})
  current.current={scopeKey,index,canSelect}
  const close=useCallback(async()=>{
    const old=active.current
    if(!old) return
    active.current=null
    old.microphone?.getTracks().forEach(t=>t.stop())
    try { await lunaRequest({action:'end',callId:old.callId},AbortSignal.timeout(4500)) } catch {}
    setSession(s=>s?.callId===old.callId?null:s)
  },[])
  useEffect(()=>{
    setStocks({});setUsed(false);setError('');setSession(null);setChooser(false);active.current=null
    let cancelled=false
    if(!uid) return
    const refresh=async()=>{
      const generation=++refreshGeneration.current
      try {const data=await lunaRequest(undefined,AbortSignal.timeout(5000));if(!cancelled&&generation===refreshGeneration.current)setStocks(normalizeStocks(data))}
      catch { /* No trusted stock available. */ }
    }
    void refresh()
    // One listener, rather than fifteen; only server-authenticated stocks are used.
    const un=onSnapshot(collection(db,'users',uid,'aid_inventory'),()=>void refresh(),()=>{})
    const refreshEvent=()=>void refresh()
    window.addEventListener('inventory_updated',refreshEvent);window.addEventListener('focus',refreshEvent)
    return ()=>{cancelled=true;un();window.removeEventListener('inventory_updated',refreshEvent);window.removeEventListener('focus',refreshEvent);const old=active.current;if(old){active.current=null;old.microphone?.getTracks().forEach(t=>t.stop());void lunaRequest({action:'end',callId:old.callId},AbortSignal.timeout(4500)).catch(()=>{})}}
  },[uid,scopeKey])
  const sessionIndex=useRef(index)
  useEffect(()=>{setChooser(false);if(active.current && sessionIndex.current!==index)void close()},[index,close])
  useEffect(()=>{if(!canSelect&&!pending)setChooser(false)},[canSelect,pending])
  useEffect(()=>{if(!error||chooser)return;const t=setTimeout(()=>setError(''),5000);return ()=>clearTimeout(t)},[error,chooser])
  const stock=Object.values(stocks).reduce((a,b)=>a+b,0)
  const open=useCallback(()=>{if(uid&&matchId&&canSelect&&!used&&!busy.current&&!active.current)setChooser(true)},[uid,matchId,canSelect,used])
  const dismiss=useCallback(()=>{if(!busy.current){setChooser(false);setError('')}},[])
  const start=useCallback(async(contactId:string,live=true,withMicrophone=true)=>{
    if(!uid || !matchId || !question || !stocks[contactId] || !getCallContact(contactId) || !canSelect || used || busy.current || active.current) return
    busy.current=true;setPending(true);setOpeningId(contactId);setError('')
    const startScope=scopeKey, startIndex=index
    let microphone:MediaStream|undefined, transferred=false
    try {
      // Verify selected contact's audio before spending exactly one call.
      let preparation:any
      if(live){
        if(withMicrophone){
          // Start both requests inside the player's tap, before any await. The Android
          // permission dialog may suspend the WebView, so keep a reference to the stream
          // even if activating playback fails. Never spend the aid on a blocked microphone.
          if(!navigator.mediaDevices?.getUserMedia)throw new Error('O microfone não está disponível neste dispositivo. Podes escrever e ouvir a IA. Nenhuma chamada gasta.')
          const audioReady=activateLunaAudio()
          const capture=navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
          const [audioResult,micResult]=await Promise.allSettled([audioReady,capture])
          if(micResult.status==='rejected'){
            const name=micResult.reason?.name
            if(name==='NotAllowedError'||name==='PermissionDeniedError'||name==='SecurityError'){
              if(Capacitor.getPlatform()==='android')throw new Error('Android bloqueou o microfone. Nas Definições › Aplicações › Acorda Portugal › Permissões, ativa Microfone. Se não existir (APK 13), abre acordaportugal.pt no Chrome ou usa texto e voz. Nenhuma chamada gasta.')
              throw new Error('Permite o microfone nas permissões do site e tenta novamente. Podes escrever e ouvir a IA. Nenhuma chamada gasta.')
            }
            if(name==='NotFoundError'||name==='DevicesNotFoundError')throw new Error('Não foi encontrado um microfone. Podes escrever e ouvir a IA. Nenhuma chamada gasta.')
            if(name==='NotReadableError'||name==='TrackStartError')throw new Error('Microfone ocupado ou bloqueado pelo sistema. Fecha outras aplicações ou escreve e ouve a IA. Nenhuma chamada gasta.')
            throw new Error('Não foi possível iniciar o microfone. Podes escrever e ouvir a IA. Nenhuma chamada gasta.')
          }
          microphone=micResult.value
          if(!microphone.getAudioTracks().some(t=>t.readyState==='live'))throw new Error('O microfone não está ativo. Nenhuma chamada gasta.')
          if(audioResult.status==='rejected')await activateLunaAudio()
        }else{
          // Explicit text-to-voice mode: no getUserMedia and no microphone permission.
          await activateLunaAudio()
        }
        if(current.current.scopeKey!==startScope||current.current.index!==startIndex||!current.current.canSelect)return
        preparation=await lunaRequest({action:'prepare-live',mode,matchId,index,question,contactId},AbortSignal.timeout(25000))
        try{await prepareLiveAudio(preparation.farewellAudio);await prepareLiveAudio(preparation.greetingAudio)}
        catch{throw new Error('Não foi possível reproduzir a voz IA. Nenhuma chamada foi gasta.')}
      }else{
        try { await prepareLunaAudio(contactId) } catch { throw new Error('Não foi possível ativar o áudio do contacto. Nenhuma ajuda foi gasta. Tenta novamente.') }
      }
      if(current.current.scopeKey!==startScope || current.current.index!==startIndex || !current.current.canSelect)return
      const data=await lunaRequest({action:'start',mode,matchId,index,question,contactId,live,...(live?{nonce:preparation.nonce}:{})},AbortSignal.timeout(7000))
      if(current.current.scopeKey!==startScope || current.current.index!==startIndex){
        void lunaRequest({action:'end',callId:data.callId}).catch(()=>{});return
      }
      ++refreshGeneration.current
      setStocks(s=>data.stocks?normalizeStocks(data):{...s,[contactId]:data.stock})
      const connected:LunaSession={...data,question:data.question || previewLunaQuestion(normalizeLunaQuestion(question)!),...(live?{microphone,greetingText:preparation.greetingText,greetingAudio:preparation.greetingAudio,farewellText:preparation.farewellText,farewellAudio:preparation.farewellAudio}:{})};transferred=true
      setUsed(true);active.current=connected;sessionIndex.current=index;setChooser(false);setSession(connected)
    } catch(e) { if(current.current.scopeKey===startScope)setError(e instanceof Error?e.message:'O contacto não conseguiu atender.') }
    finally {if(!transferred)microphone?.getTracks().forEach(t=>t.stop());busy.current=false;setPending(false);setOpeningId(null)}
  },[uid,matchId,question,stocks,canSelect,used,mode,index,scopeKey])
  return {stock,stocks,session,chooser,openingId,pending,used,error,open,dismiss,start,close,blocked:pending||Boolean(session)}
}
