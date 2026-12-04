'use client'

import { useId } from 'react'
import { cn } from '@/lib/utils'
import styles from './VaultCinema.module.css'

interface VaultArtworkProps {
  open?: boolean
  locks?: number
  className?: string
}

/** One articulated, resolution-independent vault for the lobby and the cinematic.
 *  The casing, cavity, hinges and door are actual separate visual layers. */
export function VaultArtwork({ open = false, locks = 0, className }: VaultArtworkProps) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const paint = (name: string) => `url(#${id}-${name})`
  return (
    <div className={cn(styles.art, className)} aria-hidden="true">
      <svg viewBox="0 0 420 268" className={styles.casing} xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id={id+'-gold'} x1="0" y1="0" x2=".83" y2="1">
            <stop stopColor="#fff5ce"/><stop offset=".18" stopColor="#e9bd63"/><stop offset=".35" stopColor="#9b5b20"/><stop offset=".56" stopColor="#ffdc8c"/><stop offset=".78" stopColor="#a9692e"/><stop offset="1" stopColor="#f4cb70"/>
          </linearGradient>
          <linearGradient id={id+'-body'} x1="0" y1="0" x2=".85" y2="1">
            <stop stopColor="#496b5e"/><stop offset=".22" stopColor="#123b2e"/><stop offset=".54" stopColor="#071712"/><stop offset=".82" stopColor="#234537"/><stop offset="1" stopColor="#070e0d"/>
          </linearGradient>
          <linearGradient id={id+'-side'} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#315646"/><stop offset=".55" stopColor="#0d211a"/><stop offset="1" stopColor="#020907"/>
          </linearGradient>
          <radialGradient id={id+'-inside'} cx=".5" cy=".7" r=".75">
            <stop stopColor="#fff3b1"/><stop offset=".21" stopColor="#d89732"/><stop offset=".48" stopColor="#664320"/><stop offset=".8" stopColor="#101a11"/><stop offset="1" stopColor="#020a08"/>
          </radialGradient>
          <radialGradient id={id+'-shadow'}>
            <stop stopColor="#000" stopOpacity=".95"/><stop offset="1" stopColor="#000" stopOpacity="0"/>
          </radialGradient>
          <linearGradient id={id+'-coin'} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#fff6bb"/><stop offset=".35" stopColor="#e3b34d"/><stop offset="1" stopColor="#a36518"/>
          </linearGradient>
        </defs>
        {/* Contact shadow and arena-reflected Portuguese accent lighting */}
        <ellipse cx="211" cy="248" rx="187" ry="17" fill={paint('shadow')}/>
        <path d="M37 74 94 28H311L371 60 388 204 353 241 88 250 42 220Z" fill="#060b09" stroke="#1b251e" strokeWidth="5"/>
        <path d="M37 74 94 28H311L371 60 344 84H68Z" fill={paint('body')} stroke={paint('gold')} strokeWidth="4" strokeLinejoin="round"/>
        <path d="M103 35H306L347 57 322 67H96L69 56Z" fill="#071c15" stroke="#b88a42" strokeWidth="1.8"/>
        <path d="M120 43H292L310 54H103Z" fill="#163e2e" stroke="#5d9c71" strokeOpacity=".8"/>
        <path d="M371 60 388 204 353 241 345 81Z" fill={paint('side')} stroke={paint('gold')} strokeWidth="3" strokeLinejoin="round"/>
        <path d="m354 102 11-11 13 107-14 16Z" fill="#060f0c" stroke="#745c34" strokeWidth="2"/>
        <path d="m362 116 5 61" stroke="#ef574e" strokeWidth="3" strokeLinecap="round"/>
        <path d="M37 74 64 64 62 211 88 250 42 220Z" fill="#0b2117" stroke={paint('gold')} strokeWidth="3"/>
        <path d="m47 108 1 70" stroke="#5affad" strokeWidth="4" strokeLinecap="round"/>
        {/* Faceted front bezel */}
        <path d="M62 65 93 43H325L359 72V216L330 245H92L58 212Z" fill={paint('gold')} stroke="#412a15" strokeWidth="3" strokeLinejoin="round"/>
        <path d="M68 69 96 50H321L351 76V212L326 237H96L65 209Z" fill={paint('body')} stroke="#fff0bc" strokeOpacity=".52" strokeWidth="1.5"/>
        <path d="M84 83 102 66H313L337 87V205L315 226H105L84 205Z" fill="#050a08" stroke={paint('gold')} strokeWidth="4"/>
        <path d="M89 87 105 72H310L331 91V201L311 220H108L90 201Z" fill={paint('inside')}/>
        <path d="m89 87 23 24h195l24-20M90 201l22-24h195l24 24M112 111v66m195-66v66" fill="none" stroke="#ffe0a2" strokeOpacity=".45" strokeWidth="2"/>
        <g opacity={open ? 1 : .22}>
          {Array.from({ length: 15 }, (_, i) => <g key={i} transform={`translate(${124+(i%5)*41} ${202-Math.floor(i/5)*11})`}>
            <ellipse rx="17" ry="6" cy="3" fill="#9d6318" stroke="#efbe60"/>
            <ellipse rx="17" ry="6" fill={paint('coin')} stroke="#ffe7a0"/>
            <ellipse rx="12" ry="3.5" fill="none" stroke="#c28e35"/>
          </g>)}
        </g>
        {/* Precision-fitted lower neon and gold thresholds */}
        <path d="M100 232H203" stroke="#53eeb6" strokeWidth="3.5" strokeLinecap="round"/>
        <path d="M216 232H322" stroke="#ee5e4d" strokeWidth="3.5" strokeLinecap="round"/>
        {[ [82,79],[336,79],[82,213],[336,213] ].map(([x,y])=><g key={`${x}-${y}`}><circle cx={x} cy={y} r="4.3" fill={paint('gold')}/><path d={`M${x-2} ${y}h4`} stroke="#66411f" strokeWidth="1.3"/></g>)}
      </svg>
      <div className={cn(styles.door, open && styles.doorOpen)}>
        <svg viewBox="0 0 253 160" className={styles.doorFace} xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id={id+'-bezel'} x1="0" y1="0" x2=".85" y2="1">
              <stop stopColor="#fff3c1"/><stop offset=".24" stopColor="#e1ae55"/><stop offset=".45" stopColor="#895018"/><stop offset=".64" stopColor="#f5d686"/><stop offset="1" stopColor="#85612a"/>
            </linearGradient>
            <linearGradient id={id+'-panel'} x1="0" y1="0" x2="1" y2="1">
              <stop stopColor="#4a7861"/><stop offset=".23" stopColor="#17422e"/><stop offset=".55" stopColor="#071d15"/><stop offset=".82" stopColor="#173c2c"/><stop offset="1" stopColor="#061510"/>
            </linearGradient>
            <radialGradient id={id+'-dial'}>
              <stop stopColor="#305b43"/><stop offset=".66" stopColor="#081d15"/><stop offset="1" stopColor="#020806"/>
            </radialGradient>
            <pattern id={id+'-brushed'} width="3" height="3" patternUnits="userSpaceOnUse"><path d="M0 1h3" stroke="#fff" strokeOpacity=".045"/></pattern>
          </defs>
          <path d="M0 17 18 0H229L253 21V139L231 160H21L0 139Z" fill={paint('bezel')} stroke="#5f3c1c" strokeWidth="1.8"/>
          <path d="M5 20 21 5H227L248 24V136L228 155H23L5 136Z" fill={paint('panel')} stroke="#ffdfa1" strokeWidth="1"/>
          <path d="M5 20 21 5H227L248 24V136L228 155H23L5 136Z" fill={paint('brushed')}/>
          <path d="M16 28 27 17H222L237 31V128L222 142H30L16 129Z" fill="none" stroke="#d3a855" strokeOpacity=".7" strokeWidth="1.6"/>
          <path d="M24 49V32l10-9H76M230 111v16l-12 9h-41" fill="none" stroke="#71eeb0" strokeWidth="2" strokeLinecap="round"/>
          <path d="M24 111v16l10 9h34" fill="none" stroke="#8d7041" strokeWidth="1.5"/>
          {[32, 127].map(y=><g key={y}><rect x="234" y={y-10} width="19" height="20" rx="3" fill={paint('bezel')} stroke="#6b4922"/><path d={`M241 ${y-5}v10`} stroke="#62421b" strokeWidth="2"/></g>)}
          <circle cx="124" cy="80" r="55" fill="#020b07" stroke={paint('bezel')} strokeWidth="5"/>
          <circle cx="124" cy="80" r="48" fill={paint('dial')} stroke="#7e9f71" strokeWidth="1.5"/>
          <g className={styles.dial} style={{ transform: `rotate(${locks * 47}deg)` }}>
            <circle cx="124" cy="80" r="42" stroke={paint('bezel')} strokeWidth="5" strokeDasharray="9 3" fill="none"/>
            {Array.from({length: 12}, (_, i) => <path key={i} d="M124 38v8" stroke="#f1d58a" strokeWidth="2" transform={`rotate(${i*30} 124 80)`}/>)}
            <path d="M124 49v62M93 80h62" stroke={paint('bezel')} strokeWidth="6" strokeLinecap="round" />
            <circle cx="124" cy="80" r="27" fill="#143a27" stroke={paint('bezel')} strokeWidth="3"/>
            {/* Armillary sphere: a miniature of the arena's gold emblem */}
            <circle cx="124" cy="80" r="20" fill="none" stroke="#ffdf94" strokeWidth="2.5"/>
            <ellipse cx="124" cy="80" rx="9" ry="20" fill="none" stroke="#eac16e" strokeWidth="2"/>
            <ellipse cx="124" cy="80" rx="20" ry="8" fill="none" stroke="#eac16e" strokeWidth="2" transform="rotate(-24 124 80)"/>
            <path d="M104 80h40" stroke="#f9df97" strokeWidth="2"/>
            <circle cx="124" cy="80" r="3" fill="#66ffbd"/>
          </g>
          {[0,1,2].map(i=><g key={i}>
            <rect x="192" y={45+i*27} width="24" height="16" rx="3" fill="#040f0b" stroke="#a27e40" strokeWidth="1.4"/>
            <rect x={locks>i?201:195} y={49+i*27} width="12" height="8" rx="2" fill={locks>i?'#62ffb8':'#c3a359'} className={styles.lockBolt}/>
          </g>)}
          <path d="M40 72H58M40 80H53M40 88H58" stroke="#dac183" strokeWidth="2" strokeLinecap="round"/>
          <path d="M19 150H73" stroke="#79edb2" strokeOpacity=".65" strokeWidth="2"/>
        </svg>
        <div className={styles.doorBack} />
      </div>
      {open && <span className={styles.cavityGlow} />}
    </div>
  )
}
