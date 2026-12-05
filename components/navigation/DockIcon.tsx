import { useId } from 'react'
import type { MainNavId } from '@/lib/main-navigation'

/* Original Portuguese arena glyphs: layered, resolution-independent metalwork.
 * Each glyph stays legible at dock size and shares its bevel/engraving palette. */
const accents: Record<MainNavId, string> = {
  home: '#5dffb1', play: '#57f5d3', ranking: '#ffd774', events: '#ff687c', shop: '#6affb4',
}

export function DockIcon({ kind, className }: { kind: MainNavId; className?: string }) {
  const id = `ap-dock-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const metal = `url(#${id}-metal)`
  const pale = `url(#${id}-pale)`
  const dark = `url(#${id}-dark)`
  const jewel = `url(#${id}-jewel)`
  const accent = accents[kind]
  const edge = '#fff0bd'
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={`${id}-metal`} x1=".2" y1="0" x2=".8" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor="#fff5ce"/><stop offset=".24" stopColor="#f3d48b"/><stop offset=".48" stopColor="#ac702d"/><stop offset=".54" stopColor="#f7db94"/><stop offset="1" stopColor="#795027"/>
        </linearGradient>
        <linearGradient id={`${id}-pale`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#fff9e3"/><stop offset=".48" stopColor="#f5d790"/><stop offset="1" stopColor="#a66b30"/>
        </linearGradient>
        <linearGradient id={`${id}-dark`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#29413f"/><stop offset=".53" stopColor="#0e2323"/><stop offset="1" stopColor="#050b12"/>
        </linearGradient>
        <linearGradient id={`${id}-jewel`} x1="0" y1="0" x2=".25" y2="1">
          <stop stopColor="#f0ffeb"/><stop offset=".37" stopColor={accent}/><stop offset="1" stopColor={accent} stopOpacity=".38"/>
        </linearGradient>
      </defs>
      {kind === 'home' && <g strokeLinejoin="round" strokeLinecap="round">
        <path d="M13 30 32 13 51 30v23l-5 5H18l-5-5Z" fill={metal} stroke="#4f331c" strokeWidth="2.5"/>
        <path d="M18 31 32 19 46 31v21H18Z" fill={dark} stroke="#ffe0a2" strokeWidth="1.5"/>
        <path d="M5.5 28 32 5.5 58.5 28 53 34 32 16 11 34Z" fill={metal} stroke={edge} strokeWidth="1.8"/>
        <path d="M9 29 32 9 55 29" stroke="#fff8de" strokeWidth="1.7"/>
        <path d="M25 52V38a7 7 0 0 1 14 0v14Z" fill={jewel} stroke={edge} strokeWidth="1.7"/>
        <path d="M32 37v15m-4-8h8" stroke="#13362a" strokeWidth="1.3"/>
        <path d="M20 33h3v7h-3zm21 0h3v7h-3z" fill="#fbe3a7"/>
        <path d="m32 21 3 3-3 3-3-3Z" fill={jewel}/>
        <path d="M13 53h38l-3 4H16Z" fill={pale} stroke="#fff0c1" strokeWidth="1.1"/>
        <path d="M18 56h10" stroke="#58f9a0" strokeWidth="1.2"/><path d="M36 56h10" stroke="#ff6864" strokeWidth="1.2"/>
      </g>}
      {kind === 'play' && <g strokeLinejoin="round" strokeLinecap="round">
        <path d="M14 15c7-5 13-3 18 0 5-3 11-5 18 0 7 4 9 14 11 27 2 12-6 15-12 9l-8-10H23l-8 10C9 57 1 54 3 42c2-13 4-23 11-27Z" fill={metal} stroke="#573719" strokeWidth="2.6"/>
        <path d="M16 19c6-3 11-1 16 2 5-3 10-5 16-2 5 4 8 15 9 24l-4 4-9-11H20L11 47l-4-4c1-9 4-20 9-24Z" fill={dark} stroke={edge} strokeWidth="1.6"/>
        <path d="M12 26h6v-6h6v6h6v6h-6v6h-6v-6h-6Z" fill={pale} stroke="#683e22" strokeWidth="1.2"/>
        <path d="M44 21l3.8 3.8L44 28.5 40.2 24.8Z" fill={jewel} stroke="#d6fcec" strokeWidth=".9"/>
        <circle cx="51" cy="30" r="3.4" fill="#ff5e65" stroke="#ffd0ab" strokeWidth="1"/><circle cx="44" cy="36" r="3.4" fill={pale}/><circle cx="37" cy="30" r="3.4" fill={jewel}/>
        <path d="M29 22h6l-3 6Z" fill={jewel}/><path d="M28 34h8" stroke="#b4e8d6" strokeWidth="1.8"/>
        <path d="M9 43 14 37m36 0 5 6" stroke="#fef1bc" strokeWidth="1.35"/>
        <path d="M16 15c5-2 10-1 15 2m3 0c5-3 10-4 14-2" stroke="#fff8dc" strokeWidth="1.55"/>
      </g>}
      {kind === 'ranking' && <g strokeLinejoin="round" strokeLinecap="round">
        <path d="M14 13H5v11c0 11 8 17 20 17v-6c-9 0-13-5-13-11v-4h5Z" fill={metal} stroke={edge} strokeWidth="1.5"/>
        <path d="M50 13h9v11c0 11-8 17-20 17v-6c9 0 13-5 13-11v-4h-5Z" fill={metal} stroke={edge} strokeWidth="1.5"/>
        <path d="M26 37h12l-2 11 7 4v5H21v-5l7-4Z" fill={metal} stroke={edge} strokeWidth="1.4"/>
        <path d="M14 8h36v14c0 13-7 21-18 25-11-4-18-12-18-25Z" fill={metal} stroke="#fff4cf" strokeWidth="1.8"/>
        <path d="M19 13h26v8c0 10-5 16-13 20-8-4-13-10-13-20Z" fill={dark} stroke="#a56d31" strokeWidth="1.2"/>
        <path d="m32 16 4 8 9 1.4-6.5 6.2 1.5 9-8-4.3-8 4.3 1.5-9-6.5-6.2 9-1.4Z" fill={jewel} stroke="#fff5cd" strokeWidth="1.2"/>
        <path d="M13 8h38l-2 5H15Z" fill={pale} stroke="#fff8e0" strokeWidth="1.1"/>
        <path d="M19 52h26l5 4v4H14v-4Z" fill={metal} stroke={edge} strokeWidth="1.4"/>
        <path d="M25 56h14" stroke="#fff1b7" strokeWidth="1.5"/>
      </g>}
      {kind === 'events' && <g strokeLinejoin="round" strokeLinecap="round">
        <path d="M12 12h40l6 6v34l-6 6H12l-6-6V18Z" fill={metal} stroke="#52391e" strokeWidth="2.4"/>
        <path d="M11 25h42v25l-4 4H15l-4-4Z" fill={dark} stroke={edge} strokeWidth="1.3"/>
        <path d="M6 17 12 12h40l6 5v10H6Z" fill={pale} stroke="#ffefbe" strokeWidth="1.1"/>
        <rect x="16" y="5" width="7" height="16" rx="3" fill={metal} stroke={edge} strokeWidth="1.35"/>
        <rect x="41" y="5" width="7" height="16" rx="3" fill={metal} stroke={edge} strokeWidth="1.35"/>
        <path d="M18 32h6m-6 7h6m-6 7h6m16-14h6m-6 7h6m-6 7h6" stroke="#9a8056" strokeWidth="2.4"/>
        <path d="m34 27-9 13h7l-4 13 13-17h-9l5-9Z" fill={jewel} stroke="#ffd9b2" strokeWidth="1.2"/>
        <path d="M13 24h38" stroke="#fff2bd" strokeWidth="1.4"/>
        <path d="M13 55h10" stroke="#60ffb0" strokeWidth="1.2"/><path d="M41 55h10" stroke="#ff657c" strokeWidth="1.3"/>
      </g>}
      {kind === 'shop' && <g strokeLinejoin="round" strokeLinecap="round">
        <path d="M10 24h44v30l-4 4H14l-4-4Z" fill={metal} stroke="#53361e" strokeWidth="2.5"/>
        <path d="M15 29h34v23H15Z" fill={dark} stroke={edge} strokeWidth="1.3"/>
        <path d="M19 35h13v17H19Z" fill={jewel} stroke="#ffecc1" strokeWidth="1.4"/>
        <path d="M25.5 36v15m-5-7.5h11" stroke="#17453b" strokeWidth="1.3"/>
        <path d="M37 33h9v19h-9Z" fill={metal} stroke={edge} strokeWidth="1.1"/>
        <path d="M40 36h3v7h-3Z" fill="#193e35"/><circle cx="43" cy="47" r="1" fill="#fff1c8"/>
        <path d="M5 23 14 9h36l9 14v5c0 4-4 7-8 4-3 3-7 3-10 0-3 3-7 3-9 0-3 3-7 3-10 0-3 3-7 3-10 0-4 3-7 0-7-4Z" fill={metal} stroke={edge} strokeWidth="1.6"/>
        <path d="M14 10h8l-5 13H6Zm17 0h5l4 13H26Zm13 0h6l8 13H49Z" fill={jewel} stroke="#376a44" strokeWidth=".7"/>
        <path d="M5.5 23h53v4" stroke="#fff7d9" strokeWidth="1.4"/>
        <path d="M15 52h35l4 5H10Z" fill={pale} stroke="#ffe8a6" strokeWidth="1.3"/>
        <path d="M21 7h22l-2 6H23Z" fill={dark} stroke={edge} strokeWidth="1.1"/>
        <path d="M25 10h14" stroke="#f8d990" strokeWidth="1.5"/>
      </g>}
    </svg>
  )
}
