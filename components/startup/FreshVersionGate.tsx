'use client'
import {useEffect} from 'react'
import {getImperativeMatchActive,isMatchActiveFromRoute} from '@/lib/game-active-state'
const SAFE=new Set(['/','/jogar','/rankings','/ranking','/eventos','/loja','/perfil','/definicoes','/download','/comunidade','/ajuda','/cofre','/conquistas','/teste-fechado','/admin/controlo'])
export function FreshVersionGate({commit}:{commit:string}){
  useEffect(()=>{
    if(!commit||commit==='local-audit')return
    let disposed=false,busy=false,pending=''
    const safe=()=>!document.documentElement.classList.contains('ap-launch-intro')&&SAFE.has(location.pathname)&&!getImperativeMatchActive()&&!isMatchActiveFromRoute(location.pathname,location.search)&&!document.querySelector('[aria-label="Resultado da partida"]')
    const refresh=()=>{
      if(disposed||!pending||!safe()||document.hidden)return
      try{
        const url=new URL(location.href)
        const marker=pending.slice(0,12)
        // The URL guards against loops even when Android blocks sessionStorage.
        if(url.searchParams.get('ap_build')===marker)return
        url.searchParams.set('ap_build',marker)
        location.replace(url.toString())
      }catch{}
    }
    const check=async()=>{
      if(busy||disposed||document.hidden)return
      busy=true
      try{
        const r=await fetch('/api/version?check='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(6000)})
        if(r.ok){const current=(await r.json())?.data?.commit;if(typeof current==='string'&&/^[a-f0-9]{40}$/i.test(current)&&current!==commit)pending=current}
      }catch{}finally{busy=false;refresh()}
    }
    const onRoute=()=>{refresh();void check()}
    const timer=setInterval(()=>void check(),30000)
    document.addEventListener('visibilitychange',onRoute)
    window.addEventListener('focus',onRoute)
    window.addEventListener('ap_menu_open',onRoute)
    window.addEventListener('ap_route_change',onRoute)
    window.addEventListener('ap_match_state_change',onRoute)
    const startup=setTimeout(()=>void check(),1800)
    return()=>{disposed=true;clearTimeout(startup);clearInterval(timer);document.removeEventListener('visibilitychange',onRoute);window.removeEventListener('focus',onRoute);window.removeEventListener('ap_menu_open',onRoute);window.removeEventListener('ap_route_change',onRoute);window.removeEventListener('ap_match_state_change',onRoute)}
  },[commit])
  return null
}
