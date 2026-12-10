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
  const [failedPhoto,setFailedPhoto]=useState('')
  const candidate=lookup?.key===lookupKey?lookup.presenter:backup
  const mayor=candidate&&!isCallPresenterIdentity(candidate.name)?candidate:undefined
  const [failedCastPhoto,setFailedCastPhoto]=useState('')
  const hostPhoto=cast?.photoUrl&&cast.photoUrl!==failedCastPhoto?cast.photoUrl:''
  useEffect(()=>{
    if(!lookupKey||!city)return
    const controller=new AbortController()
    void fetch('/api/presenter/municipality?'+new URLSearchParams({city,district:district||''}),{signal:controller.signal}).then(r=>r.ok?r.json():null).then(data=>{if(data?.presenter&&!controller.signal.aborted)setLookup({key:lookupKey,presenter:data.presenter})}).catch(()=>{})
    return()=>controller.abort()
  },[lookupKey,city,district])
  const mayorName=mayor?.name||'Presidência municipal'
  const portraitUrl=mayor?.photo&&mayor.photo!==failedPhoto?mayor.photo:''
  const identity=local?mayorName:cast?.name||'Vasco'
  const assets=presenterAssets(identity)
  const line=presenterLine(moment,prompt,round+(cast?.offset||0))
  const {status,mouth,replay}=usePresenterVoice({line,identity,speechKey:roundKey+':'+moment,questionId:moment==='question'?questionId:undefined,enabled:!blocked,intro:moment==='question'?presenterIntro(round):undefined})
  const pose=mouth<.14?0:mouth<.52?1:2
  const speaking=status==='speaking'&&!blocked,canPlay=voices&&!blocked&&status!=='loading'&&!speaking
  const label=!voices?'Locução desativada':blocked?'Em pausa':speaking?(moment==='question'?'A ler a pergunta':'Locução IA'):status==='loading'?'A preparar locução':status==='ready'?'Toca para ouvir':status==='unavailable'?'Toca para tentar de novo':moment==='question'?'É a tua vez':'Resultado'
  return <section className={[className,s.stage,compact?s.compact:''].filter(Boolean).join(' ')} data-presenter-build={PRESENTER_BUILD} data-moment={moment} data-speaking={speaking} data-reduced={reduced} data-voice-status={status} aria-label={tribute?`Retrato de referência de ${cast!.name}; narração IA, sem participação real`:local?`${mayorName}, referência municipal; narração IA sem participação real`:"Vasco, apresentador virtual"} data-performance={assets?'authorised':'reference'} data-cast={tribute?"tribute":local?"local":"original"}>
    <div className={s.broadcast}>
      <div className={s.character} aria-hidden="true">
        <div className={s.light}/>
        <div className={s.figure} data-mouth={reduced||!speaking?0:pose}>
          {assets ? <><img className={s.portrait} src={assets.rest} alt="" draggable={false}/><img className={s.speechPose} src={assets.open} alt="" draggable={false}/><VascoFaceRig key={identity} assets={assets} moment={moment} mouth={speaking?mouth:0} speaking={speaking} round={round} reduced={reduced}/></> : local ? <div className={s.municipalPortrait}>{portraitUrl?<img src={portraitUrl} referrerPolicy="no-referrer" alt="" draggable={false} onError={()=>setFailedPhoto(portraitUrl)}/>:<span className={s.municipalInitials}>{mayor?mayor.name.split(/\s+/).filter(Boolean).filter((_,i,a)=>i===0||i===a.length-1).map(w=>w[0]).join(""):"PT"}</span>}<i aria-hidden="true"/></div> : tribute ? <div className={s.exclusivePortrait}>{hostPhoto?<img className={s.castPortrait} src={hostPhoto} referrerPolicy="no-referrer" alt="" draggable={false} onError={()=>setFailedCastPhoto(hostPhoto)}/>:<span className={s.municipalInitials}>{cast!.name.split(/\s+/).filter((_,i,a)=>i===0||i===a.length-1).map(w=>w[0]).join('')}</span>}</div> : <>
          {/* Both aligned renders are loaded at once: no frame/network flicker. */}
          <img className={s.portrait} src={PRESENTER_PORTRAIT} alt="" draggable={false}/>
          <img className={s.speechPose} src={PRESENTER_SPEECH_POSE} alt="" draggable={false}/>
          <VascoFaceRig moment={moment} mouth={speaking?mouth:0} speaking={speaking} round={round} reduced={reduced}/>
          </>}
        </div>
      </div>
      <div className={s.info}>
        <div className={s.kicker}><i aria-hidden="true"/> {cast?.studio||'ESTÚDIO NACIONAL'}</div>
        <div className={s.name}>{local?mayorName:cast?.name||"Vasco"}<span>.</span></div>
        <div className={tribute||local?s.castDisclosure:s.signature}>{assets?"AVATAR VIRTUAL · NARRAÇÃO IA":tribute?"RETRATO DE REFERÊNCIA · NARRAÇÃO IA":local?(mayor?.verified?"PRESIDÊNCIA MUNICIPAL · NARRAÇÃO IA":mayor?"ELEITO EM 2025 · POR CONFIRMAR · NARRAÇÃO IA":"MUNICÍPIO POR IDENTIFICAR · NARRAÇÃO IA"):"O TEU APRESENTADOR"}</div>
        {tribute&&cast?.photoSource&&<a className={s.photoCredit} href={cast.photoSource} target="_blank" rel="noopener noreferrer" aria-label="Fonte e licença da fotografia">Foto: fonte e créditos ↗</a>}
        <div className={s.signal}>
          <div className={s.wave} aria-hidden="true" data-mouth={pose}>{[.38,.68,1,.56,.86,.46,.74].map((h,i)=><i key={i} style={{height:`${h*100}%`}}/>)}</div>
          <span>{local?"Narração IA · sem participação real":label}</span>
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
