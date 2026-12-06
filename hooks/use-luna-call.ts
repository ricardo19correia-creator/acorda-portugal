'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import { auth, db } from '@/lib/firebase'
import { doc, onSnapshot } from 'firebase/firestore'
import { LUNA_AID_ID, type LunaSession } from '@/lib/luna'
import { prepareLunaAudio } from '@/lib/luna-audio'

export async function lunaRequest(body?: object, signal?:AbortSignal) {
  const token=await auth.currentUser?.getIdToken()
  if (!token) throw new Error('Inicia sessão para usar a Luna.')
  const response=await fetch('/api/luna/call',{
    method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal,
    headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})
  })
  const data=await response.json()
  if (!response.ok) throw new Error(data.message || 'Ligação indisponível.')
  return data
}

export function useLunaCall(uid:string|undefined,mode:'solo'|'duel',matchId:string|undefined,index:number,question:any) {
  const [stock,setStock]=useState(0), [session,setSession]=useState<LunaSession|null>(null)
  const [pending,setPending]=useState(false), [used,setUsed]=useState(false), [error,setError]=useState('')
  const active=useRef<LunaSession|null>(null), busy=useRef(false)
  const scopeKey=`${uid || ''}:${matchId || ''}`
  const current=useRef({scopeKey,index})
  current.current={scopeKey,index}
  const close=useCallback(async()=>{
    const old=active.current
    if(!old) return
    active.current=null
    // Keep the modal/clock locked until the duel deadline is restored.
    try { await lunaRequest({action:'end',callId:old.callId},AbortSignal.timeout(4500)) } catch {}
    setSession(s=>s?.callId===old.callId?null:s)
  },[])
  useEffect(()=>{
    setStock(0);setUsed(false);setError('');setSession(null);active.current=null
    let cancelled=false
    if(!uid) return
    const refresh=async()=>{
      try {const data=await lunaRequest(undefined,AbortSignal.timeout(5000));if(!cancelled)setStock(Math.max(0,Number(data.stock)||0))}
      catch { /* No trusted stock available. */ }
    }
    void refresh()
    const un=onSnapshot(doc(db,'users',uid,'aid_inventory',LUNA_AID_ID),()=>void refresh(),()=>{})
    const refreshEvent=()=>void refresh()
    window.addEventListener('inventory_updated',refreshEvent);window.addEventListener('focus',refreshEvent)
    return ()=>{cancelled=true;un();window.removeEventListener('inventory_updated',refreshEvent);window.removeEventListener('focus',refreshEvent);const old=active.current;if(old){active.current=null;void lunaRequest({action:'end',callId:old.callId},AbortSignal.timeout(4500)).catch(()=>{})}}
  },[uid,scopeKey])
  const sessionIndex=useRef(index)
  useEffect(()=>{ if(active.current && sessionIndex.current!==index)void close() },[index,close])
  useEffect(()=>{if(!error)return;const t=setTimeout(()=>setError(''),5000);return ()=>clearTimeout(t)},[error])
  const start=useCallback(async()=>{
    if(!uid || !matchId || !question || !stock || used || busy.current || active.current) return
    busy.current=true;setPending(true);setError('')
    const startScope=scopeKey, startIndex=index
    try {
      // Never spend a call before its greeting and all four answers can actually play.
      try { await prepareLunaAudio() } catch { throw new Error('Não foi possível ativar o áudio da Luna. Nenhuma ajuda foi gasta. Tenta novamente.') }
      if(current.current.scopeKey!==startScope || current.current.index!==startIndex)return
      const data=await lunaRequest({action:'start',mode,matchId,index,question},AbortSignal.timeout(7000))
      if(current.current.scopeKey!==startScope || current.current.index!==startIndex){
        void lunaRequest({action:'end',callId:data.callId}).catch(()=>{});return
      }
      setStock(data.stock);setUsed(true);active.current=data;sessionIndex.current=index;setSession(data)
    } catch(e) { if(current.current.scopeKey===startScope)setError(e instanceof Error?e.message:'A Luna não conseguiu atender.') }
    finally {busy.current=false;setPending(false)}
  },[uid,matchId,question,stock,used,mode,index,scopeKey])
  return {stock,session,pending,used,error,start,close,blocked:pending||Boolean(session)}
}
