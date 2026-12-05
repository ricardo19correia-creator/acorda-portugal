'use client'

import type { ReactNode } from 'react'
import { ArrowRight, Play } from 'lucide-react'
import { MusicControl } from '@/context/AudioContext'
import { safeRandomUUID } from '@/lib/utils'
import styles from './Lobby.module.css'

interface HomeHeroProps {
  onStartGame: (route: string) => void
  isAuthenticated: boolean
  children?: ReactNode
}

export function HomeHero({ onStartGame, children }: HomeHeroProps) {
  return (
    <section aria-label="Menu principal" className={styles.hero}>
      <div className={styles.title}>
        <p className={styles.eyebrow}><span />O desafio de uma nação<span /></p>
        <h1 className={styles.titleText}><span>ACORDA</span><span>PORTUGAL</span></h1>
        <div className={styles.flagLine} aria-hidden="true" />
        <p className={styles.subtitle}>Desafio Nacional</p>
      </div>
      <div className={styles.stage}>
        <MusicControl lobby />
        {children}
      </div>
      <div className={styles.primaryWrap}>
        <p className={styles.tagline}>Partida clássica · 10 perguntas</p>
        <button type="button" className={styles.primary} onClick={() => onStartGame(`/jogar?cat=desafio-nacional&gameType=normal&game=${safeRandomUUID()}`)}>
          <span className={styles.primaryFill} aria-hidden="true" />
          <Play className={styles.playIcon} aria-hidden="true" fill="currentColor" />
          <span>JOGAR AGORA</span>
          <ArrowRight className={styles.arrowIcon} aria-hidden="true" />
        </button>
      </div>
    </section>
  )
}
