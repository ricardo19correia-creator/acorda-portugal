'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Check, ShieldCheck, Flame, Lock, Sparkles, Trophy, Wallet, Backpack, ChevronRight, Gift } from 'lucide-react'
import type { VaultRewardInfo } from '@/lib/vault-service'
import { cn } from '@/lib/utils'
import { VaultArtwork } from './VaultArtwork'
import { getVaultRewardPresentation } from './reward-presentation'
import type { VaultAnimStage } from './InteractiveDailyVault'
import styles from './VaultCinema.module.css'

const PHASES: Record<Exclude<VaultAnimStage, 'IDLE'>, string> = {
  CINEMA_FOCUS: 'A ativar o mecanismo',
  RUMBLE: 'A validar a recompensa',
  LOCK_SEQUENCE: 'A libertar as trancas',
  DOOR_OPENING: 'Cofre desbloqueado',
  JACKPOT_REVEAL: 'Tesouro conquistado',
  DISSOLVE_EXIT: 'Recompensa guardada',
}
interface Props {
  stage: Exclude<VaultAnimStage, 'IDLE'>
  locks: number
  reward: VaultRewardInfo | null
  streak: number
  special?: boolean
  reducedMotion: boolean
  onCollect: () => void
}

export function VaultCinema({stage, locks, reward, streak, special, reducedMotion, onCollect}: Props) {
  const dialog=useRef<HTMLDivElement>(null)
  const collect=useRef<HTMLButtonElement>(null)
  const exit=stage==='DISSOLVE_EXIT'
  const reveal=stage==='JACKPOT_REVEAL'||exit
  const open=stage==='DOOR_OPENING'||reveal
  const prize = reward ? getVaultRewardPresentation(reward) : null
  const rewardKind=!reveal||reward?.type==='acordas'?'gold':prize?.effect==='audience'?'violet':'cyan'
  const progress=stage==='CINEMA_FOCUS'?12:stage==='RUMBLE'?26:stage==='LOCK_SEQUENCE'?30+locks*15:stage==='DOOR_OPENING'?88:100

  useEffect(()=>{
    const before=document.activeElement as HTMLElement|null
    const oldOverflow=document.body.style.overflowY
    const root=document.getElementById('app-main-layout')
    const dock=document.getElementById('mobile-bottom-dock')
    const rootWasInert=root?.inert,dockWasInert=dock?.inert
    if(root)root.inert=true
    if(dock)dock.inert=true
    document.body.style.overflowY='hidden'
    dialog.current?.focus({preventScroll:true})
    return ()=>{
      document.body.style.overflowY=oldOverflow
      if(root)root.inert=Boolean(rootWasInert)
      if(dock)dock.inert=Boolean(dockWasInert)
      if(before?.isConnected)before.focus({preventScroll:true})
    }
  },[])
  useEffect(()=>{if(stage==='JACKPOT_REVEAL')collect.current?.focus({preventScroll:true})},[stage])
  // Load only the actual prize as soon as the server has selected it, before
  // the door animation completes. Do not fetch/render seven large images at once.
  useEffect(() => {
    if (!prize?.image) return
    const img = new Image()
    img.src = prize.image
  }, [prize?.image])

  return createPortal(<div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="vault-cinema-title" data-stage={stage} data-vault-design="tesouro-v6" data-reveal={reveal} data-reward={rewardKind} data-prize={reveal ? prize?.effect : undefined} style={reveal && prize ? {'--accent':prize.accent,'--prize-soft':prize.softAccent} as CSSProperties : undefined} data-special={Boolean(special)} className={cn(styles.overlay,exit&&styles.exit,reducedMotion&&styles.reduced)} onKeyDown={e=>{
    if(e.key==='Tab'){e.preventDefault();if(reveal&&!exit)collect.current?.focus({preventScroll:true});else dialog.current?.focus({preventScroll:true})}
    if(e.key==='Escape'&&stage==='JACKPOT_REVEAL')onCollect()
  }}>
    <div className={styles.backdrop} aria-hidden="true"/>
    <div className={styles.ambient} aria-hidden="true"/>
    <div className={styles.chamberLights} aria-hidden="true"><i/><i/></div>
    <div className={styles.cinema}>
      <header className={styles.heading}>
        <div className={styles.brandLine}><img src="/logo-oficial.png" width={52} height={52} alt=""/><span>ACORDA PORTUGAL <small>• RECOMPENSA DIÁRIA</small></span><i/></div>
        <div className={styles.kicker}>{special&&reveal?'RECOMPENSA ESPECIAL · 7.º DIA':'ARCA LUSITANA · ACESSO SEGURO'}</div>
        <h2 id="vault-cinema-title">{reveal?'Tesouro conquistado':'Tesouro Nacional'}</h2>
        <p role="status" aria-live="polite" className={styles.phase}><span/>{PHASES[stage]}</p>
      </header>
      <div className={styles.presentation}>
        <div className={styles.mechanism}>
          <div className={cn(styles.stage,stage==='RUMBLE'&&styles.rumble,open&&styles.opened)}>
            <div className={styles.platform} aria-hidden="true"><i/><i/><i/></div>
            <div className={styles.ring} aria-hidden="true"/>
            <div className={styles.beams} aria-hidden="true"/>
            <div className={styles.aurora} aria-hidden="true"><i/><i/></div>
            <div className={styles.scan} aria-hidden="true"/>
            <VaultArtwork open={open} locks={locks} className={styles.stageArt}/>
            <div className={styles.shockwave} aria-hidden="true"/>
            {stage==='LOCK_SEQUENCE'&&!reducedMotion&&<span key={locks} className={styles.lockPulse} aria-hidden="true"/>}
            {open&&!reducedMotion&&<div className={styles.sparks} aria-hidden="true">{Array.from({length:24},(_,i)=><i key={i} style={{'--x':((i%6)-2.5)*45+'px','--y':-55-(i%7)*24+'px','--delay':(i%6)*.06+'s'} as CSSProperties}/>)}</div>}
          </div>
          <div className={styles.security}>
            <div className={styles.meterLabel}><span><ShieldCheck size={14}/> DESBLOQUEIO BLINDADO</span><b>{open?'DESBLOQUEADO':locks+'/3'}</b></div>
            <div className={styles.meter} aria-label={'Trancas desbloqueadas: '+locks+' de 3'}>{[1,2,3].map(n=>{
              const DoneIcon=locks>=n?Check:Lock
              return <span key={n} className={cn(styles.meterItem,locks>=n&&styles.meterDone)}><DoneIcon size={16} aria-hidden="true"/><span>TRANCA 0{n}</span></span>
            })}</div>
            <div className={styles.progress} role="progressbar" aria-label="Progresso da abertura" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><i style={{width:progress+'%'}}/></div>
          </div>
        </div>
        {reveal&&reward&&prize&&<div className={styles.reveal} key={reward.id}>
          <div className={styles.rewardPanel} data-reward-id={reward.id}>
            <div className={styles.rewardTop}><Trophy size={15}/> {special?'Prémio de sequência':prize.label}</div>
            <div className={styles.rewardShowcase}>
              <div className={styles.rewardSpot} aria-hidden="true"/>
              <div className={styles.prizeRays} aria-hidden="true"/>
              <div className={styles.rewardOrbit} aria-hidden="true"><i/><i/><i/></div>
              <div className={styles.prizePlatform} aria-hidden="true"><i/><i/><i/></div>
              <div className={styles.prizeCore} aria-hidden="true">
                <div className={styles.rewardArt} data-kind={reward.type}>
                  {prize.image ? <img src={prize.image} alt="" width={560} height={560} decoding="async" draggable={false}/> : <Gift size={100} strokeWidth={1.4}/>}
                </div>
              </div>
              <div className={styles.prizeShockwave} aria-hidden="true"/>
              <Sparkles className={styles.rewardStar} size={22} aria-hidden="true"/>
              {!reducedMotion&&<div className={styles.prizeMotes} aria-hidden="true">{Array.from({length:12},(_,i)=><i key={i} style={{'--mx':(12+(i*29)%80)+'%','--my':(8+(i*31)%82)+'%','--md':(i%5)*.24+'s'} as CSSProperties}/>)}</div>}
            </div>
            <div className={styles.rewardDetails}>
              <div className={styles.rewardReceived}><Check size={12}/> {reward.type==='acordas'?'ACORDAS RECEBIDAS':'AJUDA RECEBIDA'}</div>
              <h3 className={styles.rewardValue}>{reward.type==='acordas'?('+'+reward.amount.toLocaleString('pt-PT')):reward.shortLabel}</h3>
              <div className={styles.rewardAmount}>{reward.type==='acordas'?'ACORDAS':reward.amount+' '+(reward.amount===1?'UNIDADE':'UNIDADES')}</div>
              {!!reward.description&&<p className={styles.rewardDesc}>{reward.description}</p>}
              <div className={styles.rewardReceipt}>{reward.type==='acordas'?<Wallet size={16}/>:<Backpack size={16}/>} <span>{reward.type==='acordas'?'Adicionado à tua carteira':'Adicionado ao inventário'}</span><Check size={15}/></div>
              {streak>0&&<div className={styles.streak}><Flame size={15}/><span>{streak} {streak===1?'dia consecutivo':'dias consecutivos'}</span><div className={styles.streakDots} aria-hidden="true">{Array.from({length:7},(_,i)=><i key={i} data-filled={i<(streak%7||7)}/>)}</div></div>}
            </div>
          </div>
          <button type="button" ref={collect} disabled={exit} onClick={onCollect} className={styles.collect}>CONTINUAR <ArrowRight size={20} aria-hidden="true"/></button>
          <p className={styles.saved}><ShieldCheck size={13}/> Recompensa guardada na tua conta.</p>
        </div>}
      </div>
      {!reveal&&<div className={styles.cinemaFooter}><span><i/> VALIDAÇÃO SEGURA</span><span>TESOURO NACIONAL <ChevronRight size={11}/></span></div>}
    </div>
    {reveal&&reward&&prize&&!reducedMotion&&<div className={styles.particles} aria-hidden="true">{Array.from({length:prize.particles},(_,i)=>{
      const angle=i/prize.particles*Math.PI*2, distance=140+(i%6)*31,coin=reward.type==='acordas'&&i%3!==0
      return <i key={i} className={cn(styles.particle,!coin&&styles.spark)} style={{'--tx':Math.cos(angle)*distance+'px','--ty':Math.sin(angle)*distance-55+'px','--rot':(i%2===0?1:-1)*(150+(i%7)*55)+'deg','--delay':(i%7)*.035+'s'} as CSSProperties}/>
    })}</div>}
  </div>,document.body)
}
