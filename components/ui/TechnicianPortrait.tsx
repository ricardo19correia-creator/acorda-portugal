'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { findOfficialAvatar, DEFAULT_AVATAR } from '@/lib/avatars'

const POSTER = '/images/avatars/avatar_15.png'
const VIDEO = '/images/avatars/avatar_15.mp4'

type MediaProps = {
  alt: string
  className?: string
  style?: CSSProperties
  loading?: 'lazy' | 'eager'
}

/** Every visible instance plays the same muted loop. Offscreen instances pause
 * without changing to an image; a static poster is used only on media failure. */
export function TechnicianPortrait({ alt, className = 'block w-full h-full object-cover rounded-full pointer-events-none', style }: MediaProps) {
  const video = useRef<HTMLVideoElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = video.current
    if (!el || failed) return
    let visible = true
    const sync = () => {
      if (visible && !document.hidden) {
        el.muted = true
        void el.play().catch(() => {})
      } else el.pause()
    }
    const observer = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync() })
      : null
    observer?.observe(el)
    document.addEventListener('visibilitychange', sync)
    el.addEventListener('canplay', sync)
    sync()
    return () => {
      observer?.disconnect()
      document.removeEventListener('visibilitychange', sync)
      el.removeEventListener('canplay', sync)
      el.pause()
    }
  }, [failed])

  if (failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={POSTER} alt={alt} className={className} style={style} />
  }
  return <video ref={video} src={VIDEO} poster={POSTER} autoPlay muted loop playsInline
    preload="metadata" role="img" aria-label={alt} data-animated-avatar="avatar_15"
    className={className} style={style} onError={() => setFailed(true)} />
}

/** Media-only avatar renderer. Accepts catalogue IDs and legacy official URLs.
 * Does not alter stored identities, avatar ownership, or enclosing layout. */
export function AvatarMedia({ src, alt, className, style, loading }: MediaProps & { src?: string | null }) {
  const item = findOfficialAvatar(src)
  if (item?.id === 'avatar_15') return <TechnicianPortrait alt={alt} className={className} style={style} />
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={item?.image || DEFAULT_AVATAR.image} alt={alt} className={className} style={style} loading={loading}
    onError={e => { if (e.currentTarget.getAttribute('src') !== DEFAULT_AVATAR.image) e.currentTarget.src = DEFAULT_AVATAR.image }} />
}
