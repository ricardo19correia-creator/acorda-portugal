'use client'
import { useCallback,useEffect,useRef,useState } from 'react'
export type AvailableVirtualOpponent={
  userId:string;displayName:string;photoURL:string;district:string;level:number;xp:number;
  matches:number;answers:number;correct:number;kind:'virtual'
}
export function useVirtualOpponents(enabled=true){
  const [opponents,setOpponents]=useState<AvailableVirtualOpponent[]>([])
  const [unavailable,setUnavailable]=useState(false)
  const inFlight=useRef<AbortController|null>(null)
  const refresh=useCallback(async()=>{
    if(!enabled||inFlight.current)return
    const controller=new AbortController();inFlight.current=controller
    const timeout=setTimeout(()=>controller.abort(),7000)
    try{
      const res=await fetch('/api/virtual-opponents',{cache:'no-store',signal:controller.signal})
      const data=await res.json()
      if(!res.ok||!Array.isArray(data.opponents))throw Error('Indisponível')
      if(!controller.signal.aborted){setOpponents(data.opponents.filter((p:AvailableVirtualOpponent)=>p.kind==='virtual'));setUnavailable(false)}
    }catch{if(inFlight.current===controller){setOpponents([]);setUnavailable(true)}}
    finally{clearTimeout(timeout);if(inFlight.current===controller)inFlight.current=null}
  },[enabled])
  useEffect(()=>{
    if(!enabled)return
    void refresh()
    const timer=setInterval(()=>{if(!document.hidden)void refresh()},10000)
    return()=>{clearInterval(timer);const c=inFlight.current;inFlight.current=null;c?.abort()}
  },[enabled,refresh])
  return {opponents,unavailable,refresh}
}
