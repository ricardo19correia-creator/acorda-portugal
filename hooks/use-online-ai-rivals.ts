'use client'
import { useEffect, useSyncExternalStore } from 'react'

type Rival={name:string;district:string;status:'available'|'playing'}
let snapshot:Rival[]|null=null
let pending=false,disabled=false
const listeners=new Set<()=>void>()
const getSnapshot=()=>snapshot
const serverSnapshot=()=>null
const subscribe=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener)}}
async function refresh(){
  if(pending||disabled||document.hidden)return
  pending=true
  try{
    const response=await fetch('/api/competition/rivals/online')
    if(response.status===404)disabled=true
    const data=response.ok?await response.json():null
    snapshot=Array.isArray(data?.rivals)?data.rivals:null
  }catch{snapshot=null}
  finally{pending=false;for(const listener of listeners)listener()}
}
export function useOnlineAiRivals(){
  useEffect(()=>{
    void refresh()
    const timer=setInterval(()=>void refresh(),20_000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[])
  return useSyncExternalStore(subscribe,getSnapshot,serverSnapshot)
}
