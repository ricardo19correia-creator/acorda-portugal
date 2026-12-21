'use client'

import React, { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Crown, Shield, Swords, Eye, BookOpen, Radar, Landmark, Compass, Sparkles, MapPin, Flag } from 'lucide-react'
import styles from './match-result-stage.module.css'

export type ResultTone = 'gold' | 'jade' | 'ember'
export type ResultTheme = 'national' | 'district' | 'city' | 'visual' | 'academy' | 'event' | 'duel' | 'competitive' | 'future' | 'random' | 'chaos' | 'category'
export function resolveResultTheme(slug = '', gameType = 'normal', eventSlug = ''): ResultTheme {
  if (/futuro/.test(slug+' '+eventSlug)) return 'future'
  if (gameType === 'event') return 'event'
  if (gameType === '1v1' || gameType === 'multiplayer') return 'duel'
  if (/distrito/.test(slug)) return 'district'
  if (/cidade/.test(slug)) return 'city'
  if (slug === 'desafio-visual') return 'visual'
  if (slug === 'academia-acorda') return 'academy'
  if (/aleatorio/.test(slug)) return 'random'
  if (/maluco|idiotas/.test(slug)) return 'chaos'
  return !slug || /^(desafio-nacional|nacional|quick)$/.test(slug) ? 'national' : 'category'
}
export const resultModeLabels: Record<ResultTheme, string> = {
  national:'PARTIDA SOLO', district:'MEU DISTRITO', city:'MINHA CIDADE', visual:'DESAFIO VISUAL', academy:'ACADEMIA ACORDA', event:'EVENTO OFICIAL', duel:'MODO LIVRE · NÃO CLASSIFICATIVO', competitive:'ARENA COMPETITIVA', future:'DESAFIA O FUTURO', random:'MODO ALEATÓRIO', chaos:'MODO MALUCO', category:'PARTIDA SOLO'
}
function ResultEmblem({theme}: {theme:ResultTheme}) {
  const icons = {city:MapPin, visual:Eye, academy:BookOpen, event:Crown, duel:Swords, competitive:Swords, future:Radar, random:Compass, chaos:Sparkles, category:Flag, national:Shield, district:Landmark}
  const Icon=icons[theme]
  const heraldic = theme==='national'||theme==='district'
  return <div className={styles.medal} data-emblem={theme} aria-hidden="true">
    <img className={styles.laurel} src="/images/results/laurel.svg" alt="" draggable={false}/>
    {heraldic ? <img className={styles.crest} src="/images/results/national-crest.svg" alt="" draggable={false}/> :
      <div className={styles.medalInner}><Icon strokeWidth={1.5}/></div>}
  </div>
}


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

export function MatchResultStage({ tone, mode, children, arena, matchKey, theme = 'national' }: {
  tone: ResultTone; mode: string; children: ReactNode; arena?: string; matchKey: string; theme?: ResultTheme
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
    <div key={matchKey} className={styles.stage} data-tone={tone} data-mode={mode} data-theme={theme} aria-label="Resultado da partida">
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

export function ResultHero({ tone, title, caption, score, label = 'PONTOS CONQUISTADOS', matchKey, category, presenter, theme = 'national' }: {
  tone: ResultTone; title: string; caption: string; score: number; label?: string; matchKey: string; category?: string; presenter?: ReactNode; theme?: ResultTheme
}) {
  const shown = useResultCount(score, matchKey)
  return <section className={styles.hero} aria-label={`${title}. ${score.toLocaleString('pt-PT')} ${label.toLowerCase()}.`}>
    <div className={styles.heroOrbits} aria-hidden="true"><i/><i/><i/></div>
    <ResultEmblem theme={theme}/>
    <div className={styles.heroTitle}><span className={styles.kicker}><span/> {category || 'PARTIDA CONCLUÍDA'} <span/></span><h1>{title}</h1></div>
    <div className={styles.score}><span className={styles.scoreLines} aria-hidden="true"/><strong aria-hidden="true">{shown.toLocaleString('pt-PT')}</strong><span className={styles.scoreLines} aria-hidden="true"/></div>
    <div className={styles.scoreLabel}>{label}</div><p className={styles.heroCaption}>{caption}</p>{presenter&&<div className={styles.resultPresenter}>{presenter}</div>}
  </section>
}

export function ResultDuelHero({ tone, title, caption, presenter, theme = 'duel' }: { tone: ResultTone; title: string; caption: string; presenter?: ReactNode; theme?: ResultTheme }) {
  return <section className={`${styles.hero} ${styles.duelHero}`}>
    <div className={styles.heroOrbits} aria-hidden="true"><i/><i/><i/></div>
    <ResultEmblem theme={theme}/>
    <div className={styles.heroTitle}><span className={styles.kicker}>DUELO CONCLUÍDO</span><h1>{title}</h1><p>{caption}</p></div>{presenter&&<div className={styles.resultPresenter}>{presenter}</div>}
  </section>
}

export { styles as resultStyles }
