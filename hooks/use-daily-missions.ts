'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/components/auth-provider'
import { formatMissionCountdown, type MissionBoard } from '@/lib/daily-missions-core'
import { fetchDailyMissions } from '@/lib/daily-missions-service'
import { playGoldCoinsShower } from '@/lib/sound-engine'

export function useDailyMissions(){
  const {user,profile,authResolved}=useAuth()
  const realUser=user&&!user.isAnonymous?user:null
  const account=realUser?.uid||'guest'
  const active=useRef(account);active.current=account
  const [snapshot,setSnapshot]=useState<{account:string;board:MissionBoard;offset:number}|null>(null)
  const [now,setNow]=useState(0)
  const [error,setError]=useState('')
  const [pending,setPending]=useState<string|null>(null)
  const seq=useRef(0), locked=useRef(false), lastRefresh=useRef(0)
  const inFlight=useRef<{account:string;id:number}|null>(null)
  const refresh=useCallback(async(claim?:{date:string;missionId:string})=>{
    if(!authResolved||(!claim&&(locked.current||inFlight.current?.account===account)))return
    const id=++seq.current
    inFlight.current={account,id}
    lastRefresh.current=Date.now()
    try{
      const token=realUser?await realUser.getIdToken():undefined
      if(active.current!==account)return
      const started=Date.now()
      const result=await fetchDailyMissions(token,claim)
      if(active.current!==account||id!==seq.current)return
      const received=Date.now()
      const offset=result.serverNow-(started+received)/2
      setNow(received);setSnapshot({account,board:result,offset});setError('')
      return result
    }catch(e){
      if(active.current===account&&id===seq.current)setError(e instanceof Error?e.message:'Erro de ligação.')
      if(claim)throw e
    }finally{if(inFlight.current?.id===id)inFlight.current=null}
  },[account,authResolved,realUser])
  useEffect(()=>{seq.current++;inFlight.current=null;locked.current=false;setPending(null);setError('');lastRefresh.current=0},[account])
  useEffect(()=>{
    if(!authResolved)return
    const update=()=>{if(document.visibilityState!=='hidden')void refresh()}
    const timer=setTimeout(update,160), interval=setInterval(update,30000)
    const onProfile=()=>{if(Date.now()-lastRefresh.current>500)update()}
    window.addEventListener('focus',update)
    window.addEventListener('profile_updated',onProfile)
    document.addEventListener('visibilitychange',update)
    return()=>{clearTimeout(timer);clearInterval(interval);window.removeEventListener('focus',update);window.removeEventListener('profile_updated',onProfile);document.removeEventListener('visibilitychange',update)}
  },[authResolved,account,profile?.gamesPlayed,profile?.questionsAnswered,profile?.xp,refresh])
  useEffect(()=>{
    const tick=()=>setNow(Date.now())
    tick();const timer=setInterval(tick,1000);return()=>clearInterval(timer)
  },[])
  const cached=snapshot?.account===account?snapshot:null
  const expired=!!cached&&now+cached.offset>=cached.board.resetsAt
  useEffect(()=>{
    if(expired&&!locked.current&&Date.now()-lastRefresh.current>3500&&authResolved&&document.visibilityState!=='hidden')void refresh()
  },[expired,now,authResolved,refresh])
  const board=cached&&!expired?cached.board:null
  const claim=useCallback(async(id:string)=>{
    if(!board||!realUser||locked.current)return
    locked.current=true;setPending(id)
    try{
      const result=await refresh({date:board.date,missionId:id})
      if(result&&!result.alreadyClaimed){try{playGoldCoinsShower()}catch{}}
      return result
    }finally{
      if(active.current===account){locked.current=false;setPending(null)}
    }
  },[board,realUser,account,refresh])
  return {
    missions:board?.missions||[], countdown:board&&cached?formatMissionCountdown(board.resetsAt,now+cached.offset):'A sincronizar…',
    loading:!board&&!error, error, pending, claim, refresh:()=>refresh(), signedIn:!!realUser,
    date:board?.date, stale:expired
  }
}
