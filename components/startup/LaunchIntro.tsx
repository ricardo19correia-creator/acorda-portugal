'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './LaunchIntro.module.css'

function dismissIntro() {
  document.documentElement.classList.remove('ap-launch-intro', 'ap-launch-exit')
}

export function LaunchIntro() {
  const video = useRef<HTMLVideoElement>(null)
  const [active, setActive] = useState(false)
  useEffect(() => {
    const root = document.documentElement
    if (!root.classList.contains('ap-launch-intro')) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { dismissIntro(); return }
    setActive(true)
    const pageShow = (event: PageTransitionEvent) => { if (event.persisted) dismissIntro() }
    const observer = new MutationObserver(() => {
      if (!root.classList.contains('ap-launch-intro')) {
        video.current?.pause()
        setActive(false)
      }
    })
    observer.observe(root, { attributes: true, attributeFilter: ['class'] })
    window.addEventListener('pageshow', pageShow)
    return () => { observer.disconnect(); window.removeEventListener('pageshow', pageShow) }
  }, [])

  useEffect(() => {
    if (!active || !video.current) return
    const media = video.current
    let disposed = false
    const play = async () => {
      try { await media.play() }
      catch {
        if (disposed) return
        // Browsers and older Android builds may block audible autoplay.
        media.muted = true
        try { await media.play() } catch { if (!disposed) dismissIntro() }
      }
    }
    void play()
    return () => { disposed = true; media.pause() }
  }, [active])

  return (
    <div id="ap-launch-screen" className={styles.screen} aria-label="Inviktus Studio">
      {active && <video ref={video} className={styles.video} src="/videos/inviktus-studio-cinematic-3d.mp4" playsInline preload="auto" disablePictureInPicture aria-label="Inviktus Studio — abertura oficial"
        onEnded={dismissIntro} onError={dismissIntro}/>}
    </div>
  )
}
