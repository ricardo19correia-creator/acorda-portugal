'use client'

import React, { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Crown, Shield, Swords, Trophy } from 'lucide-react'
import styles from './match-result-stage.module.css'

export type ResultTone = 'gold' | 'jade' | 'ember'

export function useResultCount(target: number, key: string, from = 0, delay = 160) {
  const [value, setValue] = useState(from)
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.hasAttribute('data-ap-reduced-motion')
    if (reduced) { setValue(target); return }
    let frame = 0
    const started = performance.now() + delay
    setValue(from)
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - started) / 1250))
      setValue(Math.round(from + (target - from) * (1 - (1 - p) ** 3)))
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, key, from, delay])
  return value
}

export function MatchResultStage({ tone, mode, children, arena, matchKey }: {
  tone: ResultTone; mode: string; children: ReactNode; arena?: string; matchKey: string
}) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
    const html = document.documentElement
    const oldHtmlOverflow = html.style.overflow
    const oldBodyOverflow = document.body.style.overflow
    html.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'
    return () => { html.style.overflow = oldHtmlOverflow; document.body.style.overflow = oldBodyOverflow }
  }, [])
  if (!mounted) return null
  return createPortal(
    <div key={matchKey} className={styles.stage} data-tone={tone} data-mode={mode} aria-label="Resultado da partida">
      <div className={styles.backdrop} style={arena ? { backgroundImage: `url("${encodeURI(arena).replace(/"/g, '%22')}")` } : undefined} aria-hidden="true" />
      <div className={styles.grid} aria-hidden="true" />
      <div className={styles.atmosphere} aria-hidden="true" />
      <div className={styles.sparks} aria-hidden="true">
        {Array.from({ length: tone === 'gold' ? 26 : 12 }, (_, i) => <i key={i} style={{ '--i': i, '--x': `${(i * 41 + 13) % 100}%`, '--delay': `${(i % 7) * .12}s`, '--drift': `${(i % 2 ? 1 : -1) * (18 + i * 4)}px` } as React.CSSProperties} />)}
      </div>
      <div className={styles.console}>
        <header className={styles.masthead}>
          <div className={styles.brand}><img src="/images/launch-logo.webp" width={36} height={36} alt="" className={styles.brandLogo}/><div><b>ACORDA PORTUGAL</b><small>DESAFIO NACIONAL</small></div></div>
          <span className={styles.mode}>{mode}</span>
        </header>
        {children}
      </div>
    </div>, document.body)
}

export function ResultHero({ tone, title, caption, score, label = 'PONTOS CONQUISTADOS', matchKey, category, presenter }: {
  tone: ResultTone; title: string; caption: string; score: number; label?: string; matchKey: string; category?: string; presenter?: ReactNode
}) {
  const shown = useResultCount(score, matchKey)
  const Icon = tone === 'gold' ? Crown : tone === 'jade' ? Trophy : Shield
  return <section className={styles.hero} aria-label={`${title}. ${score.toLocaleString('pt-PT')} pontos.`}>
    <div className={styles.heroOrbits} aria-hidden="true"><i/><i/><i/></div>
    <div className={styles.medal} aria-hidden="true"><div className={styles.medalInner}><Icon strokeWidth={1.6} /></div><div className={styles.wings}><span/><span/><span/><span/></div></div>
    <div className={styles.heroTitle}><span className={styles.kicker}><span/> {category || 'PARTIDA CONCLUÍDA'} <span/></span><h1>{title}</h1></div>
    <div className={styles.score}><span className={styles.scoreLines} aria-hidden="true"/><strong aria-hidden="true">{shown.toLocaleString('pt-PT')}</strong><span className={styles.scoreLines} aria-hidden="true"/></div>
    <div className={styles.scoreLabel}>{label}</div><p className={styles.heroCaption}>{caption}</p>{presenter&&<div className={styles.resultPresenter}>{presenter}</div>}
  </section>
}

export function ResultDuelHero({ tone, title, caption, presenter }: { tone: ResultTone; title: string; caption: string; presenter?: ReactNode }) {
  const Icon = tone === 'gold' ? Crown : tone === 'jade' ? Swords : Shield
  return <section className={`${styles.hero} ${styles.duelHero}`}>
    <div className={styles.heroOrbits} aria-hidden="true"><i/><i/><i/></div>
    <div className={styles.medal} aria-hidden="true"><div className={styles.medalInner}><Icon strokeWidth={1.6}/></div><div className={styles.wings}><span/><span/><span/><span/></div></div>
    <div className={styles.heroTitle}><span className={styles.kicker}>DUELO CONCLUÍDO</span><h1>{title}</h1><p>{caption}</p></div>{presenter&&<div className={styles.resultPresenter}>{presenter}</div>}
  </section>
}

export { styles as resultStyles }
