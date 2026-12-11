'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './LaunchIntro.module.css'

const MAX_MS = 4900
const EXIT_MS = 320

function dismissIntro() {
  const root = document.documentElement
  if (!root.classList.contains('ap-launch-intro') || root.classList.contains('ap-launch-exit')) return
  root.classList.add('ap-launch-exit')
  window.setTimeout(() => root.classList.remove('ap-launch-intro', 'ap-launch-exit'), EXIT_MS)
}

export function LaunchIntro() {
  const video = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  const [active, setActive] = useState(false)
  useEffect(() => {
    const root = document.documentElement
    if (!root.classList.contains('ap-launch-intro')) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) { dismissIntro(); return }
    setActive(true)
    const start = Number(root.dataset.apLaunchPainted) || Number(root.dataset.apLaunchStarted) || performance.now()
    const timer = window.setTimeout(dismissIntro, Math.max(0, MAX_MS - (performance.now() - start)))
    const pageShow = (event: PageTransitionEvent) => { if (event.persisted) dismissIntro() }
    const observer = new MutationObserver(() => {
      if (!root.classList.contains('ap-launch-intro') || root.classList.contains('ap-launch-exit')) {
        video.current?.pause()
        setActive(false)
      }
    })
    observer.observe(root, { attributes:true, attributeFilter:['class'] })
    window.addEventListener('pageshow', pageShow)
    return () => { window.clearTimeout(timer); observer.disconnect(); window.removeEventListener('pageshow', pageShow) }
  }, [])

  return (
    <div id="ap-launch-screen" className={styles.screen} aria-label="Acorda Portugal Studio">
      <div className={styles.fallback} aria-hidden="true">
        <div className={styles.emblem}>?</div>
        <div className={styles.wordmark}>ACORDA PORTUGAL<span>STUDIO</span></div>
      </div>
      {active && <video ref={video} className={styles.video} data-playing={playing} src="/videos/studio-opening-v1.webm" autoPlay muted playsInline preload="auto" disablePictureInPicture aria-hidden="true"
        onPlaying={() => setPlaying(true)} onEnded={dismissIntro} onError={() => {setPlaying(false); window.setTimeout(dismissIntro, 650)}}/>}
      <button type="button" className={styles.skip} data-ap-launch-skip="true" onClick={dismissIntro}>Saltar <span aria-hidden="true">›</span></button>
    </div>
  )
}
