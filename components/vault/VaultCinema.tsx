'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Check, Coins, Crosshair, Flame, Lock, Snowflake, Sparkles, Users } from 'lucide-react'
import type { VaultRewardInfo } from '@/lib/vault-service'
import { cn } from '@/lib/utils'
import { VaultArtwork } from './VaultArtwork'
import type { VaultAnimStage } from './InteractiveDailyVault'
import styles from './VaultCinema.module.css'

const PHASES: Record<Exclude<VaultAnimStage, 'IDLE'>, string> = {
  CINEMA_FOCUS: 'A ativar o mecanismo',
  RUMBLE: 'A validar a recompensa',
  LOCK_SEQUENCE: 'A libertar as trancas',
  DOOR_OPENING: 'Cofre desbloqueado',
  JACKPOT_REVEAL: 'Recompensa conquistada',
  DISSOLVE_EXIT: 'Recompensa guardada',
}

interface Props {
  stage: Exclude<VaultAnimStage, 'IDLE'>
  locks: number
  reward: VaultRewardInfo | null
  streak: number
  reducedMotion: boolean
  onCollect: () => void
}

export function VaultCinema({stage, locks, reward, streak, reducedMotion, onCollect}: Props) {
  const dialog = useRef<HTMLDivElement>(null)
  const collect = useRef<HTMLButtonElement>(null)
  const exit = stage === 'DISSOLVE_EXIT'
  const reveal = stage === 'JACKPOT_REVEAL' || exit
  const open = stage === 'DOOR_OPENING' || reveal
  const RewardIcon = reward?.type === 'acordas' ? Coins : reward?.aidId === 'AID_004' ? Snowflake : reward?.aidId === 'AID_003' ? Users : Crosshair

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const oldOverflow = document.body.style.overflowY
    const root = document.getElementById('app-main-layout')
    const dock = document.getElementById('mobile-bottom-dock')
    const rootWasInert = root?.inert
    const dockWasInert = dock?.inert
    if (root) root.inert = true
    if (dock) dock.inert = true
    document.body.style.overflowY = 'hidden'
    dialog.current?.focus({preventScroll:true})
    return () => {
      document.body.style.overflowY = oldOverflow
      if (root) root.inert = Boolean(rootWasInert)
      if (dock) dock.inert = Boolean(dockWasInert)
      if (before?.isConnected) before.focus({preventScroll:true})
    }
  }, [])

  useEffect(() => {
    if (stage === 'JACKPOT_REVEAL') collect.current?.focus({preventScroll:true})
  }, [stage])

  return createPortal(
    <div
      ref={dialog}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="vault-cinema-title"
      data-stage={stage}
      className={cn(styles.overlay, exit && styles.exit, reducedMotion && styles.reduced)}
      onKeyDown={e => {
        if (e.key === 'Tab') {
          e.preventDefault()
          if (reveal && !exit) collect.current?.focus({preventScroll:true})
          else dialog.current?.focus({preventScroll:true})
        }
        if (e.key === 'Escape' && stage === 'JACKPOT_REVEAL') onCollect()
      }}
    >
      <div className={styles.backdrop} aria-hidden="true" />
      <div className={styles.ambient} aria-hidden="true" />
      <div className={styles.cinema}>
        <header className={styles.heading}>
          <div className={styles.kicker}>Acorda Portugal · Tesouro Nacional</div>
          <h2 id="vault-cinema-title">COFRE DIÁRIO</h2>
          <p role="status" aria-live="polite" className={styles.phase}>{PHASES[stage]}</p>
        </header>
        <div className={cn(styles.stage,stage==='RUMBLE'&&styles.rumble,open&&styles.opened)}>
          <div className={styles.platform} aria-hidden="true" />
          <div className={styles.ring} aria-hidden="true" />
          <div className={styles.beams} aria-hidden="true" />
          <VaultArtwork open={open} locks={locks} className={styles.stageArt} />
          <div className={styles.shockwave} aria-hidden="true" />
          {stage==='LOCK_SEQUENCE'&&!reducedMotion&&<span key={locks} className={styles.lockPulse} aria-hidden="true"/>}
        </div>
        <div className={styles.meter} aria-label={`Trancas desbloqueadas: ${locks} de 3`}>
          {[1,2,3].map(n => {
            const DoneIcon = locks >= n ? Check : Lock
            return <span key={n} className={cn(styles.meterItem,locks>=n&&styles.meterDone)}><DoneIcon aria-hidden="true" /> 0{n}</span>
          })}
        </div>
        {reveal && reward && <>
          {!reducedMotion && <div className={styles.particles} aria-hidden="true">
            {Array.from({length: 28},(_,i) => {
              const angle=(i/28)*Math.PI*2
              const distance=100+(i%5)*30
              const coin=reward.type==='acordas'&&i%3!==0
              return <i key={i} className={cn(styles.particle,!coin&&styles.spark)} style={{
                '--tx':`${Math.cos(angle)*distance}px`,
                '--ty':`${Math.sin(angle)*distance-55}px`,
                '--rot':`${(i%2===0?1:-1)*(180+(i%7)*45)}deg`,
                '--delay':`${(i%7)*.035}s`,
              } as CSSProperties}/>
            })}
          </div>}
          <div className={styles.reveal}>
            <div className={styles.rewardPanel}>
              <div className={styles.rewardTop}><Sparkles aria-hidden="true"/>RECOMPENSA DIÁRIA RECEBIDA</div>
              <div className={styles.rewardIcon}><RewardIcon aria-hidden="true"/></div>
              <h3 className={styles.rewardValue}>{reward.label}</h3>
              {!!reward.description && <p className={styles.rewardDesc}>{reward.description}</p>}
              {streak > 0 && <div className={styles.streak}><Flame aria-hidden="true"/>{streak} {streak===1?'dia consecutivo':'dias consecutivos'}</div>}
            </div>
            <button type="button" ref={collect} disabled={exit} onClick={onCollect} className={styles.collect}>
              RECOLHER RECOMPENSA <ArrowRight aria-hidden="true"/>
            </button>
          </div>
        </>}
      </div>
    </div>,
    document.body
  )
}
