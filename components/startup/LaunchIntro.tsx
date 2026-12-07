'use client'

import { useEffect, type CSSProperties } from 'react'
import styles from './LaunchIntro.module.css'

const INTRO_MIN_MS = 2900
const EXIT_MS = 480

function dismissIntro() {
  const root = document.documentElement
  if (!root.classList.contains('ap-launch-intro') || root.classList.contains('ap-launch-exit')) return
  root.classList.add('ap-launch-exit')
  window.setTimeout(() => root.classList.remove('ap-launch-intro', 'ap-launch-exit'), EXIT_MS)
}

// Deterministic values keep the server and client renders identical. These
// particles use only compositor-friendly transforms and opacity.
const embers = Array.from({ length: 28 }, (_, index) => {
  const x = (index * 37 + 11) % 100
  return {
    '--x': `${x}%`, '--y': `${(index * 29 + 19) % 100}%`,
    '--drift': `${(index % 2 ? 1 : -1) * (22 + index % 7 * 12)}px`,
    '--delay': `${-index * .17}s`, '--duration': `${2.5 + index % 6 * .48}s`,
    '--size': `${index % 5 === 0 ? 3 : 1 + index % 2}px`,
    '--ember': x < 36 ? '#77ffd5' : x > 64 ? '#ff7250' : '#ffe9a7',
  } as CSSProperties
})

/** A short, server-rendered cinematic for cold starts only. It never waits on
 * Firebase, and the independent bootstrap timeout prevents a blocked menu. */
export function LaunchIntro() {
  useEffect(() => {
    const root = document.documentElement
    if (!root.classList.contains('ap-launch-intro')) return
    const started = Number(root.dataset.apLaunchPainted) || performance.now()
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const remaining = Math.max(0, (reduced ? 350 : INTRO_MIN_MS) - (performance.now() - started))
    const timer = window.setTimeout(dismissIntro, remaining)
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) dismissIntro() }
    window.addEventListener('pageshow', onPageShow)
    return () => { window.clearTimeout(timer); window.removeEventListener('pageshow', onPageShow) }
  }, [])

  return (
    <div id="ap-launch-screen" className={styles.screen} aria-label="Acorda Portugal — Desafio Nacional">
      <div className={styles.ambient} aria-hidden="true" />
      <div className={styles.stage} aria-hidden="true" />
      <div className={styles.energy} aria-hidden="true" />
      <div className={styles.particles} aria-hidden="true">
        {embers.map((style, index) => <i key={index} style={style} />)}
      </div>
      <div className={styles.vignette} aria-hidden="true" />
      <div className={styles.topline}><span className={styles.line} /><span className={styles.diamond} /> <b>DESAFIO NACIONAL</b> <span className={styles.diamond} /><span className={styles.line} /></div>
      <button type="button" className={styles.skip} data-ap-launch-skip="true" onClick={dismissIntro}>Saltar <span aria-hidden="true">›</span></button>
      <div className={styles.portal} aria-hidden="true">
        <div className={styles.halo} />
        <div className={styles.glint} />
        <div className={styles.brandLogo} />
        <div className={styles.lightCut} />
      </div>
      <div className={styles.headline}>
        <div className={styles.eyebrow}><span /> UM PAÍS. UM DESAFIO. <span /></div>
        <p>PORTUGAL, <strong>ESTÁS PRONTO?</strong></p>
      </div>
      <div className={styles.lower} role="status" aria-live="polite">
        <div className={styles.loadingLabel}><span className={styles.signal} /> A preparar a arena <span className={styles.loadingDots} aria-hidden="true">···</span></div>
        <div className={styles.loadingTrack} aria-hidden="true"><i /></div>
        <div className={styles.countryLine}><span className={styles.flag}><i /><i /></span> FEITO COM ORGULHO EM PORTUGAL</div>
      </div>
    </div>
  )
}
