'use client'

import { useId, type CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import styles from './VaultCinema.module.css'

interface VaultArtworkProps {
  open?: boolean
  locks?: number
  compact?: boolean
  className?: string
}

const PORTRAIT = '/images/vault/daily-vault-isolated.png'

/** The original metal vault art is the same in the lobby and in the cinematic.
 * A perspective-matched cavity and articulated door are layered over its front.
 * The vault never contains a visual promise of a particular prize. */
export function VaultArtwork({ open = false, locks = 0, compact = false, className }: VaultArtworkProps) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  return <div className={cn(styles.art, className)} data-open={open} data-locks={locks} aria-hidden="true">
    <img className={styles.casing} src={PORTRAIT} alt="" draggable={false} width={538} height={407} decoding="async" />
    {!compact && <>
      <svg viewBox="0 0 538 407" className={styles.cavity} xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id={id+'-rim'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#e9deb5"/><stop offset=".18" stopColor="#5a6260"/><stop offset=".48" stopColor="#202924"/><stop offset=".75" stopColor="#bda56f"/><stop offset="1" stopColor="#171e1c"/></linearGradient>
          <radialGradient id={id+'-interior'} cx=".66" cy=".7" r=".78"><stop stopColor="#fff8d0"/><stop offset=".25" stopColor="#d38c37"/><stop offset=".48" stopColor="#4d3423"/><stop offset=".8" stopColor="#101e19"/><stop offset="1" stopColor="#060d0a"/></radialGradient>
          <clipPath id={id+'-opening'}><path d="M197 61 L493 111 515 132 516 354 499 377 198 365 Z"/></clipPath>
        </defs>
        <path d="M185 46 L497 100 526 123 529 361 513 389 185 374Z" fill={'url(#'+id+'-rim)'} stroke="#1b2620" strokeWidth="3" />
        <path d="M197 61 L493 111 515 132 516 354 499 377 198 365Z" fill="#060d0a" stroke="#c8b282" strokeWidth="3" />
        <g clipPath={'url(#'+id+'-opening)'}>
          <path d="M197 61 L493 111 515 132 516 354 499 377 198 365Z" fill={'url(#'+id+'-interior)'}/>
          <path d="M197 61 254 110 477 146 515 132M198 365 255 322 476 328 499 377M254 110V322M477 146V328" fill="none" stroke="#ffe0a2" strokeOpacity=".40" strokeWidth="3"/>
          <path d="M198 365 255 322 476 328 499 377Z" fill="#f3b454" fillOpacity=".24"/>
          <path d="M210 78 210 345 224 348 224 83Z" fill="#ffd17a" opacity=".8"/>
          <path d="M493 133 493 352" stroke="#ffeab0" strokeWidth="6" strokeLinecap="round" opacity=".8"/>
          <g transform="translate(378 235)" opacity=".75">
            <circle r="49" fill="none" stroke="#ffedba" strokeWidth="2"/>
            <ellipse rx="20" ry="49" fill="none" stroke="#fff1ba" strokeWidth="2" transform="rotate(-20)"/>
            <ellipse rx="49" ry="19" fill="none" stroke="#fff1ba" strokeWidth="2" transform="rotate(-20)"/>
            <path d="M-49 0H49" stroke="#ffffff" strokeWidth="2" transform="rotate(-20)"/>
            <circle r="4" fill="#fff9dc"/>
          </g>
          <path d="M219 344 486 355" stroke="#fff0b0" strokeWidth="4" strokeLinecap="round"/>
        </g>
      </svg>
      <div className={cn(styles.door,open&&styles.doorOpen)} style={{'--lock-turn':locks?'rotate('+locks*67+'deg)':'rotate(0deg)'} as CSSProperties}>
        <img className={styles.doorFace} src={PORTRAIT} alt="" draggable={false} width={538} height={407}/>
        <img className={styles.wheel} src={PORTRAIT} alt="" draggable={false} width={538} height={407}/>
        <span className={styles.wheelLight}/>
        <div className={styles.doorBolts}>{[1,2,3].map(n=><i key={n} data-unlocked={locks>=n}/>)}</div>
      </div>
      {open&&<><span className={styles.cavityGlow}/><span className={styles.cavityRay}/></>}
    </>}
  </div>
}
