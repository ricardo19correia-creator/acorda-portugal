import { useId } from 'react'

/** Original, scalable metal emblems, with inset gemstone colours matching the three modes. */
export function ModeEmblem({ mode, className }: { mode: 'duel' | 'humor' | 'vision'; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const metal = 'url(#'+id+'-metal)', edge = 'url(#'+id+'-edge)', gem = 'url(#'+id+'-gem)'
  return <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
    <defs>
      <linearGradient id={id+'-metal'} x1="0" x2=".8" y1="0" y2="1"><stop stopColor="#fff4cc"/><stop offset=".26" stopColor="#c89543"/><stop offset=".47" stopColor="#fff2b6"/><stop offset=".7" stopColor="#b68337"/><stop offset="1" stopColor="#664421"/></linearGradient>
      <linearGradient id={id+'-edge'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff0b4"/><stop offset=".48" stopColor="#98703c"/><stop offset="1" stopColor="#472812"/></linearGradient>
      <radialGradient id={id+'-gem'} cx=".34" cy=".2" r=".92"><stop stopColor={mode==='duel'?'#d0fff0':mode==='humor'?'#ffd3c2':'#fff6b8'}/><stop offset=".36" stopColor={mode==='duel'?'#3fcfa4':mode==='humor'?'#ef8379':'#e9b55b'}/><stop offset="1" stopColor={mode==='duel'?'#0c4d43':mode==='humor'?'#5c182b':'#60451b'}/></radialGradient>
    </defs>
    {mode==='duel' && <>
      <g transform="rotate(-44 32 32)"><path d="M27 48V14L32 4l5 10v34Z" fill={metal} stroke={edge} strokeWidth="1.6"/><path d="M32 8v33" stroke="#fff9d6" strokeWidth="1.3"/><rect x="21" y="41" width="22" height="6" rx="3" fill={metal} stroke="#815329"/><rect x="28" y="47" width="8" height="10" rx="2" fill={gem} stroke="#f6ce83"/><circle cx="32" cy="58" r="4" fill={metal}/></g>
      <g transform="rotate(44 32 32)"><path d="M27 48V14L32 4l5 10v34Z" fill={metal} stroke={edge} strokeWidth="1.6"/><path d="M32 8v33" stroke="#fff9d6" strokeWidth="1.3"/><rect x="21" y="41" width="22" height="6" rx="3" fill={metal} stroke="#815329"/><rect x="28" y="47" width="8" height="10" rx="2" fill={gem} stroke="#f6ce83"/><circle cx="32" cy="58" r="4" fill={metal}/></g>
    </>}
    {mode==='humor' && <>
      <path d="M6 17Q18 20 24 6L32 13 40 6Q46 20 58 17L54 37Q50 55 32 60 14 55 10 37Z" fill={metal} stroke={edge} strokeWidth="2"/>
      <path d="M11 21Q22 25 32 17 42 25 53 21L49 37Q45 50 32 55 19 50 15 37Z" fill={gem} stroke="#f9d091" strokeWidth="1.4"/>
      <path d="M17 29Q22 23 28 30L26 34Q21 37 17 32ZM36 30Q42 23 47 29L47 32Q43 37 38 34Z" fill="#341921"/>
      <path d="M20 39Q32 47 44 39 40 51 32 51 24 51 20 39Z" fill="#341921"/><path d="M24 42Q32 46 40 42" stroke="#ffe2c4" strokeWidth="2.6" strokeLinecap="round"/>
      <circle cx="24" cy="6" r="3" fill={metal}/><circle cx="40" cy="6" r="3" fill={metal}/>
    </>}
    {mode==='vision' && <>
      <path d="M2 32Q16 10 32 10T62 32Q48 54 32 54T2 32Z" fill={metal} stroke={edge} strokeWidth="2"/>
      <path d="M8 32Q20 16 32 16T56 32Q44 48 32 48T8 32Z" fill="#152721" stroke="#fff0ba" strokeWidth="1.2"/>
      <circle cx="32" cy="32" r="15" fill={gem} stroke={metal} strokeWidth="2"/><circle cx="32" cy="32" r="9" stroke="#f7dc8c" strokeWidth="1.5" fill="#17261d"/><circle cx="32" cy="32" r="5" fill="#070e0d"/>
      <circle cx="28" cy="27" r="3.5" fill="#fff9e5"/><path d="M4 13V5h10M50 5h10v8M4 51v8h10M50 59h10v-8" stroke={metal} strokeWidth="2.8" fill="none" strokeLinecap="round"/>
    </>}
  </svg>
}
