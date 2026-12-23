'use client'

import type { ReactNode } from 'react'
import { ArrowRight, Play } from 'lucide-react'
import { safeRandomUUID } from '@/lib/utils'
import { guestTrialUrl } from '@/lib/guest-trial'
import styles from './Lobby.module.css'

interface HomeHeroProps {
  onStartGame: (route: string) => void
  isAuthenticated: boolean
  children?: ReactNode
}

export function HomeHero({ onStartGame, isAuthenticated, children }: HomeHeroProps) {
  return (
    <section aria-label="Menu principal" className={styles.hero} data-lobby-design="armilar-v4">
      <div className={styles.title}>
        <p className={styles.eyebrow}><span />O desafio de uma nação<span /></p>
        <h1 className={styles.titleText}><span>ACORDA</span><span>PORTUGAL</span></h1>
        <div className={styles.flagLine} aria-hidden="true" />
        <p className={styles.subtitle}>Desafio Nacional</p>
      </div>
      <div className={styles.stage}>
        <div className={styles.armillary} aria-hidden="true">
          <div className={styles.holoAura} />
          <div className={styles.holoPedestal}><i/><i/></div>
          <div className={styles.holoBeam} />
          <div className={styles.holoGlobe}>
            <div className={styles.holoOrbit}><i/><i/></div>
            <img className={styles.holoImage} src="/images/lobby-armillary.webp" alt="" width={512} height={512} draggable={false} />
            <span className={styles.holoGlimmer}/>
          </div>
        </div>
        {children}
      </div>
      <div className={styles.primaryWrap}>
        <p className={styles.tagline}>{isAuthenticated ? 'Partida clássica · 10 perguntas' : 'Experimenta gratuitamente · sem conta'}</p>
        <button type="button" className={styles.primary} onClick={() => onStartGame(isAuthenticated ? `/jogar?cat=desafio-nacional&gameType=normal&game=${safeRandomUUID()}` : guestTrialUrl(safeRandomUUID()))}>
          <span className={styles.primaryFill} aria-hidden="true" />
          <Play className={styles.playIcon} aria-hidden="true" fill="currentColor" />
          <span>{isAuthenticated?'JOGAR AGORA':'EXPERIMENTAR SEM CONTA'}</span>
          <ArrowRight className={styles.arrowIcon} aria-hidden="true" />
        </button>
      </div>
    </section>
  )
}
