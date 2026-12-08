'use client'
import {useEffect,useState} from 'react'
import {useGamePreference} from '@/components/settings/GamePreferenceSync'
import {usePresenterVoice} from '@/hooks/use-presenter-voice'
import {presenterLine,PRESENTER_ATLAS,type PresenterMoment} from '@/lib/presenter'
import s from './match-presenter.module.css'
type Props={className?:string;roundKey:string;round:number;prompt:string;moment:PresenterMoment;questionId?:string;blocked?:boolean;compact?:boolean}
export function MatchPresenter({className,roundKey,round,prompt,moment,questionId,blocked=false,compact=false}:Props){
  const reduced=useGamePreference('reducedMotion'),voices=useGamePreference('voices')
  const line=presenterLine(moment,prompt,round)
  const {status,mouth}=usePresenterVoice({line,speechKey:roundKey+':'+moment,questionId:moment==='question'?questionId:undefined,enabled:!blocked})
  const [blink,setBlink]=useState(false)
  useEffect(()=>{
    if(reduced||status==='speaking')return
    let off:ReturnType<typeof setTimeout>;const timer=setInterval(()=>{setBlink(true);off=setTimeout(()=>setBlink(false),140)},4100)
    return()=>{clearInterval(timer);clearTimeout(off);setBlink(false)}
  },[reduced,status])
  const frame=reduced?0:status==='speaking'?mouth:moment==='correct'||moment==='win'?3:blink?4:0
  return <div className={[className,s.stage,compact?s.compact:''].filter(Boolean).join(' ')} data-moment={moment} data-speaking={status==='speaking'} data-reduced={reduced} aria-label="Vasco, apresentador virtual">
    <div className={s.broadcast}>
      <div className={s.identity}><span className={s.eyebrow}><i/> AP · ESTÚDIO NACIONAL</span><strong>VASCO</strong><small>APRESENTADOR VIRTUAL</small></div>
      <div className={s.character} aria-hidden="true"><div className={s.halo}/><div className={s.figure} style={{backgroundImage:`url(${PRESENTER_ATLAS})`,backgroundPosition:`${frame*25}% 50%`}}/><div className={s.podium}/></div>
      <div className={s.signal}><div className={s.wave} aria-hidden="true">{Array.from({length:7},(_,i)=><i key={i} style={{animationDelay:`${i*.075}s`}}/>)}</div><span>{!voices?'Voz desligada':blocked?'Em pausa':status==='speaking'?'Em direto':status==='loading'?'A preparar voz':status==='unavailable'?'Voz indisponível':moment==='question'?'A tua vez':moment==='locked'?'Em suspense':'Resultado'}</span></div>
    </div>
  </div>
}
