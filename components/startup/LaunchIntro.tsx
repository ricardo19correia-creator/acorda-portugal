'use client'

import { useEffect } from 'react'
import styles from './LaunchIntro.module.css'

const INTRO_MIN_MS = 2100
const EXIT_MS = 420

function dismissIntro() {
  const root = document.documentElement
  if (!root.classList.contains('ap-launch-intro')) return
  root.classList.add('ap-launch-exit')
  window.setTimeout(() => root.classList.remove('ap-launch-intro', 'ap-launch-exit'), EXIT_MS)
}

/** Server-rendered, zero-video launch sequence. Only the initial home document
 * opts in, via the early layout script; navigation never replays the intro. */
export function LaunchIntro() {
  useEffect(() => {
    const root = document.documentElement
    if (!root.classList.contains('ap-launch-intro')) return
    const started = Number(root.dataset.apLaunchStarted) || performance.now()
    const remaining = Math.max(0, INTRO_MIN_MS - (performance.now() - started))
    const timer = window.setTimeout(dismissIntro, remaining)
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) dismissIntro() }
    window.addEventListener('pageshow', onPageShow)
    return () => { window.clearTimeout(timer); window.removeEventListener('pageshow', onPageShow) }
  }, [])

  return (
    <div id="ap-launch-screen" className={styles.screen} aria-label="Acorda Portugal — Desafio Nacional">
      <div className={styles.backdrop} aria-hidden="true" />
      <div className={styles.ambient} aria-hidden="true" />
      <div className={styles.vignette} aria-hidden="true" />
      <div className={styles.topline}><span /> <b>PORTUGAL</b> <span /></div>
      <button type="button" className={styles.skip} onClick={dismissIntro}>Saltar <span aria-hidden="true">›</span></button>
      <div className={styles.centre}>
        <div className={styles.orbitStage} aria-hidden="true">
          <svg className={styles.orbitSvg} viewBox="0 0 640 640" fill="none">
            <defs>
              <linearGradient id="launch-gold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#ffefbe" />
                <stop offset=".24" stopColor="#b27a2a" />
                <stop offset=".5" stopColor="#ffdb82" />
                <stop offset=".7" stopColor="#765117" />
                <stop offset="1" stopColor="#f3c45f" />
              </linearGradient>
              <linearGradient id="launch-colours" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="#51fcb1" /><stop offset=".48" stopColor="#ffe9a8" /><stop offset="1" stopColor="#ff5346" />
              </linearGradient>
            </defs>
            <circle cx="320" cy="320" r="288" stroke="#d5b66d" strokeOpacity=".28" strokeWidth="1" />
            <circle cx="320" cy="320" r="280" stroke="#d5b66d" strokeOpacity=".5" strokeWidth="8" strokeDasharray="1 13" />
            <circle cx="320" cy="320" r="254" stroke="#e9b65b" strokeOpacity=".36" strokeWidth="2" />
            <g className={styles.outerRing}>
              <circle cx="320" cy="320" r="300" stroke="url(#launch-gold)" strokeWidth="3" strokeDasharray="170 48 36 90 8 100" opacity=".8" />
              <path d="M320 12v18M320 610v18M12 320h18M610 320h18" stroke="#ffe0a2" strokeWidth="2" />
              <path d="M320 27l9 15h-18zM320 613l-9-15h18z" fill="#ffe0a2" />
            </g>
            <g className={styles.innerRing}>
              <ellipse cx="320" cy="320" rx="264" ry="130" transform="rotate(-34 320 320)" stroke="url(#launch-colours)" strokeWidth="5" />
              <ellipse cx="320" cy="320" rx="264" ry="130" transform="rotate(34 320 320)" stroke="url(#launch-gold)" strokeWidth="3" opacity=".8" />
              <ellipse cx="320" cy="320" rx="130" ry="264" stroke="url(#launch-gold)" strokeWidth="2" opacity=".48" />
              <circle cx="81" cy="210" r="4" fill="#c4ffd6" />
              <circle cx="548" cy="426" r="4" fill="#ffb151" />
            </g>
          </svg>
          <div className={styles.lightSweep} />
          <div className={styles.brandLogo} />
        </div>
        <p className={styles.motto}>O conhecimento é o teu poder.</p>
      </div>
      <div className={styles.lower} role="status" aria-live="polite">
        <div className={styles.loadingLabel}><span className={styles.signal} /> A preparar a arena</div>
        <div className={styles.loadingTrack} aria-hidden="true"><i /></div>
        <div className={styles.countryLine}><span /> FEITO EM PORTUGAL <span /></div>
      </div>
    </div>
  )
}
