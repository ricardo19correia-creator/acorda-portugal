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
const PORTRAIT = '/images/vault/armilar-vault.webp'

/** One emerald/obsidian safe in both the arena and the actual ceremony.
 * The door's hinge, circular mechanism and cavity track the generated front-facing prop. */
export function VaultArtwork({ open = false, locks = 0, compact = false, className }: VaultArtworkProps) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  return <div className={cn(styles.art, className)} data-open={open} data-locks={locks} aria-hidden="true">
    <img className={styles.casing} src={PORTRAIT} alt="" draggable={false} width={650} height={650} decoding="async" />
    {!compact && <>
      <svg viewBox="0 0 540 540" className={styles.cavity} xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id={id+'-rim'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff0b7"/><stop offset=".18" stopColor="#a27539"/><stop offset=".45" stopColor="#1c2522"/><stop offset=".75" stopColor="#e9b65f"/><stop offset="1" stopColor="#69411a"/></linearGradient>
          <radialGradient id={id+'-interior'} cx=".5" cy=".72" r=".77"><stop stopColor="#fff9cd"/><stop offset=".25" stopColor="#d98f32"/><stop offset=".46" stopColor="#5e3a1a"/><stop offset=".69" stopColor="#11382d"/><stop offset="1" stopColor="#040b0c"/></radialGradient>
          <clipPath id={id+'-opening'}><path d="M108 144 135 123H399L429 148V414L399 436H136L108 412Z"/></clipPath>
        </defs>
        <rect x="92" y="106" width="356" height="345" rx="26" fill={'url(#'+id+'-rim)'} stroke="#090e0d" strokeWidth="5"/>
        <path d="M108 144 135 123H399L429 148V414L399 436H136L108 412Z" stroke="#eacf9b" fill="#060c0c" strokeWidth="2"/>
        <g clipPath={'url(#'+id+'-opening)'}>
          <path d="M108 144 135 123H399L429 148V414L399 436H136L108 412Z" fill={'url(#'+id+'-interior)'}/>
          <path d="M108 144 157 174H380L429 148M108 412 157 374H380L429 414M157 174V374M380 174V374" fill="none" stroke="#ffe0a2" strokeOpacity=".6" strokeWidth="3"/>
          <path d="M108 412 157 374H380L429 414 399 436H136Z" fill="#f3b454" fillOpacity=".38"/>
          <path d="M118 146 118 412M418 146 418 412" stroke="#ffeab0" strokeWidth="5" strokeLinecap="round" opacity=".8"/>
          <g transform="translate(270 274)" opacity=".8" fill="none" stroke="#ffedba" strokeWidth="2">
            <circle r="65"/><ellipse rx="25" ry="65" transform="rotate(-20)"/><ellipse rx="65" ry="24" transform="rotate(-20)"/><path d="M-65 0H65" transform="rotate(-20)"/><circle r="4" fill="#fff9dc"/>
          </g>
          <path d="M121 412H419" stroke="#fff0b0" strokeWidth="4" strokeLinecap="round"/>
        </g>
      </svg>
      <div className={cn(styles.door,open&&styles.doorOpen)} style={{'--lock-turn':'rotate('+locks*67+'deg)'} as CSSProperties}>
        <img className={styles.doorFace} src={PORTRAIT} alt="" draggable={false} width={650} height={650}/>
        <img className={styles.wheel} src={PORTRAIT} alt="" draggable={false} width={650} height={650}/>
        <span className={styles.wheelLight}/>
        <div className={styles.doorBolts}>{[1,2,3].map(n=><i key={n} data-unlocked={locks>=n}/>)}</div>
      </div>
      {open&&<><span className={styles.cavityGlow}/><span className={styles.cavityRay}/></>}
    </>}
  </div>
}
