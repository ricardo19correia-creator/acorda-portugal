'use client'
import {useEffect} from 'react'
import {getImperativeMatchActive,isMatchActiveFromRoute} from '@/lib/game-active-state'
const SAFE=new Set(['/','/jogar','/rankings','/ranking','/eventos','/loja','/perfil','/definicoes','/download'])
export function FreshVersionGate({commit}:{commit:string}){
  useEffect(()=>{
    if(!commit||commit==='local-audit')return
    let disposed=false,busy=false,pending=''
    const safe=()=>SAFE.has(location.pathname)&&!getImperativeMatchActive()&&!isMatchActiveFromRoute(location.pathname,location.search)&&!document.querySelector('[aria-label="Resultado da partida"]')
    const refresh=()=>{
      if(disposed||!pending||!safe()||document.hidden)return
      try{
        const id='ap_build_reload_'+pending
        if(sessionStorage.getItem(id))return
        sessionStorage.setItem(id,'1')
        const url=new URL(location.href);url.searchParams.set('ap_build',pending.slice(0,12));location.replace(url.toString())
      }catch{}
    }
    const check=async()=>{
      if(busy||disposed||document.hidden)return
      busy=true
      try{
        const r=await fetch('/api/version',{cache:'no-store',signal:AbortSignal.timeout(6000)})
        if(r.ok){const current=(await r.json())?.data?.commit;if(typeof current==='string'&&/^[a-f0-9]{40}$/i.test(current)&&current!==commit)pending=current}
      }catch{}finally{busy=false;refresh()}
    }
    const onRoute=()=>{refresh();void check()}
    const timer=setInterval(()=>void check(),90000)
    document.addEventListener('visibilitychange',onRoute)
    window.addEventListener('focus',onRoute)
    window.addEventListener('ap_route_change',onRoute)
    window.addEventListener('ap_match_state_change',onRoute)
    const startup=setTimeout(()=>void check(),1800)
    return()=>{disposed=true;clearTimeout(startup);clearInterval(timer);document.removeEventListener('visibilitychange',onRoute);window.removeEventListener('focus',onRoute);window.removeEventListener('ap_route_change',onRoute);window.removeEventListener('ap_match_state_change',onRoute)}
  },[commit])
  return null
}
