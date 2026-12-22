'use client'

import { useEffect, useRef, useState } from 'react'

const POSTER = '/images/avatars/avatar_15.png'
const VIDEO = '/images/avatars/avatar_15.mp4'

/** Only the existing Técnico avatar gets this animated media. */
export function TechnicianPortrait({ alt }: { alt: string }) {
  const root = useRef<HTMLSpanElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [visible, setVisible] = useState(false)
  const [reduced, setReduced] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduced(media.matches)
    sync()
    media.addEventListener('change', sync)
    const el = root.current
    if (!el || !('IntersectionObserver' in window)) {
      setVisible(true)
      return () => media.removeEventListener('change', sync)
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(el)
    return () => {
      observer.disconnect()
      media.removeEventListener('change', sync)
    }
  }, [])

  useEffect(() => {
    const sync = () => {
      const el = video.current
      if (!el) return
      if (visible && !reduced && !document.hidden) void el.play().catch(() => {})
      else el.pause()
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [visible, reduced, failed])

  return <span ref={root} className="relative block w-full h-full overflow-hidden rounded-full pointer-events-none">
    {!failed && !reduced && visible ? (
      <video ref={video} src={VIDEO} poster={POSTER} muted loop playsInline preload="metadata"
        role="img" aria-label={alt} className="block h-full w-full object-cover rounded-full"
        onError={() => setFailed(true)} />
    ) : (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={POSTER} alt={alt} className="block h-full w-full object-cover rounded-full" />
    )}
  </span>
}
