'use client'
import {useEffect,useState} from 'react'
import {municipalPresenter,type MunicipalPresenter} from '@/lib/municipal-presenters'
import {useGamePreference} from '@/components/settings/GamePreferenceSync'
import {usePresenterVoice} from '@/hooks/use-presenter-voice'
import {VascoFaceRig} from './vasco-face-rig'
import {presenterCast,presenterAssets,isCallPresenterIdentity,presenterLine,PRESENTER_PORTRAIT,PRESENTER_SPEECH_POSE,presenterIntro,PRESENTER_BUILD,type PresenterMoment,type PresenterTerritory} from '@/lib/presenter'
import s from './match-presenter.module.css'

type Props={categorySlug?:string;territory?:PresenterTerritory;className?:string;roundKey:string;round:number;prompt:string;moment:PresenterMoment;questionId?:string;blocked?:boolean;compact?:boolean}
export function MatchPresenter({categorySlug,territory,className,roundKey,round,prompt,moment,questionId,blocked=false,compact=false}:Props){
  const reduced=useGamePreference('reducedMotion'),voices=useGamePreference('voices')
  const cast=categorySlug ? presenterCast(categorySlug,territory) : undefined
  const tribute=Boolean(cast?.portrait), local=Boolean(cast?.territory)
  const city=local?territory?.city:undefined,district=local?territory?.district:undefined
  const backup=municipalPresenter(city,district)
  const lookupKey=backup?backup.district+':'+backup.city:''
  const [lookup,setLookup]=useState<{key:string;presenter:MunicipalPresenter}|null>(null)
  const candidate=lookup?.key===lookupKey?lookup.presenter:backup
  const mayor=candidate&&!isCallPresenterIdentity(candidate.name)?candidate:undefined
  useEffect(()=>{
    if(!lookupKey||!city)return
    const controller=new AbortController()
    void fetch('/api/presenter/municipality?'+new URLSearchParams({city,district:district||''}),{signal:controller.signal}).then(r=>r.ok?r.json():null).then(data=>{if(data?.presenter&&!controller.signal.aborted)setLookup({key:lookupKey,presenter:data.presenter})}).catch(()=>{})
    return()=>controller.abort()
  },[lookupKey,city,district])
  const mayorName=mayor?.name||'Presidência municipal'
  const identity=local?mayorName:cast?.name||'Vasco'
  const assets=presenterAssets(identity)
  const virtualFallback=!assets&&(tribute||local)
  const displayName=virtualFallback?'Vasco':identity
  const line=presenterLine(moment,prompt,round+(cast?.offset||0))
  const {status,mouth,replay}=usePresenterVoice({line,identity:displayName,speechKey:roundKey+':'+moment,questionId:moment==='question'?questionId:undefined,enabled:!blocked,intro:moment==='question'?presenterIntro(round):undefined})
  const pose=mouth<.14?0:mouth<.52?1:2
  const speaking=status==='speaking'&&!blocked,canPlay=voices&&!blocked&&status!=='loading'&&!speaking
  const label=!voices?'Locução desativada':blocked?'Em pausa':speaking?(moment==='question'?'A ler a pergunta':'Locução IA'):status==='loading'?'A preparar locução':status==='ready'?'Toca para ouvir':status==='unavailable'?'Toca para tentar de novo':moment==='question'?'É a tua vez':'Resultado'
  return <section className={[className,s.stage,compact?s.compact:''].filter(Boolean).join(' ')} data-presenter-build={PRESENTER_BUILD} data-moment={moment} data-speaking={speaking} data-reduced={reduced} data-voice-status={status} aria-label={`${displayName}, apresentador virtual; narração IA${virtualFallback?`; referência temática: ${identity}`: ''} `} data-performance={assets?'authorised':'virtual'} data-cast={tribute?"tribute":local?"local":"original"}>
    <div className={s.broadcast}>
      <div className={s.character} aria-hidden="true">
        <div className={s.light}/>
        <div className={s.figure} data-mouth={reduced||!speaking?0:pose}>
          <img className={s.portrait} src={assets?.rest||PRESENTER_PORTRAIT} alt="" draggable={false}/>
          <img className={s.speechPose} src={assets?.open||PRESENTER_SPEECH_POSE} alt="" draggable={false}/>
          <VascoFaceRig key={displayName} assets={assets} moment={moment} mouth={speaking?mouth:0} speaking={speaking} round={round} reduced={reduced}/>
          <div className={s.halo} />
          <div className={s.stageParticles}>{Array.from({length:7},(_,i)=><i key={i}/>)}</div>
        </div>
      </div>
      <div className={s.info}>
        <div className={s.kicker}><i aria-hidden="true"/> {cast?.studio||'ESTÚDIO NACIONAL'}</div>
        <div className={s.name}>{displayName}<span>.</span></div>
        <div className={s.castDisclosure}>APRESENTADOR VIRTUAL · NARRAÇÃO IA</div>
        {virtualFallback&&<div className={s.reference}>Referência temática: {identity}</div>}
        <div className={s.signal}>
          <div className={s.wave} aria-hidden="true" data-mouth={pose}>{[.38,.68,1,.56,.86,.46,.74].map((h,i)=><i key={i} style={{height:`${h*100}%`}}/>)}</div>
          <span>{label}</span>
        </div>
      </div>
      <button className={s.listen} type="button" aria-label={status==='ready'?'Ouvir pergunta':status==='unavailable'?'Tentar locução novamente':'Repetir locução'} title={voices?'Ouvir novamente':'Locução desativada nas definições'} disabled={!canPlay} onClick={e=>{e.stopPropagation();replay()}}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5 6 9H3v6h3l5 4V5Z"/>
          {voices?<><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18.5 6a8 8 0 0 1 0 12"/></>:<path d="m16 9 5 6m0-6-5 6"/>}
        </svg>
      </button>
      <div className={s.lowerLine} aria-hidden="true"/>
    </div>
  </section>
}
