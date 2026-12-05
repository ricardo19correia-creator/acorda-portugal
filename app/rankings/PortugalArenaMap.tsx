'use client'
import React from 'react'
import type { DistrictCardData } from '@/lib/rankings'
import styles from './ranking-arena.module.css'

// Stylised tactical map (not a survey map). Shared borders roughly follow the
// north/south geography, with insular regions in separate insets.
const districts: {name:string; label:string; d:string; x:number; y:number}[] = [
  {name:'Viana do Castelo',label:'Viana',d:'M78 15 114 8 139 22 132 48 98 50 72 37Z',x:105,y:30},
  {name:'Braga',label:'Braga',d:'M72 37 98 50 132 48 149 66 138 88 92 85 67 70Z',x:105,y:69},
  {name:'Vila Real',label:'V. Real',d:'M139 22 168 17 185 36 183 71 167 105 138 88 149 66 132 48Z',x:163,y:60},
  {name:'Bragança',label:'Bragança',d:'M168 17 202 8 232 28 233 62 221 95 192 108 167 105 183 71 185 36Z',x:204,y:57},
  {name:'Porto',label:'Porto',d:'M67 70 92 85 138 88 137 117 107 126 78 115 56 105Z',x:95,y:105},
  {name:'Aveiro',label:'Aveiro',d:'M56 105 78 115 107 126 120 153 94 174 61 165 49 145Z',x:80,y:144},
  {name:'Viseu',label:'Viseu',d:'M138 88 167 105 170 142 154 173 120 153 107 126 137 117Z',x:140,y:132},
  {name:'Guarda',label:'Guarda',d:'M167 105 192 108 221 95 216 135 205 176 174 184 154 173 170 142Z',x:191,y:145},
  {name:'Coimbra',label:'Coimbra',d:'M49 145 61 165 94 174 120 153 154 173 145 199 105 209 70 199 43 182Z',x:98,y:186},
  {name:'Castelo Branco',label:'C. Branco',d:'M154 173 174 184 205 176 224 207 213 233 175 244 145 223 145 199Z',x:185,y:213},
  {name:'Leiria',label:'Leiria',d:'M43 182 70 199 105 209 96 235 62 251 37 235 31 208Z',x:67,y:223},
  {name:'Santarém',label:'Santarém',d:'M105 209 145 199 145 223 175 244 159 275 124 287 98 267 62 251 96 235Z',x:122,y:249},
  {name:'Lisboa',label:'Lisboa',d:'M37 235 62 251 98 267 84 288 55 304 23 288 25 265Z',x:53,y:274},
  {name:'Portalegre',label:'Portalegre',d:'M175 244 213 233 226 263 215 295 177 308 159 275Z',x:194,y:273},
  {name:'Setúbal',label:'Setúbal',d:'M55 304 84 288 98 267 124 287 127 323 108 352 80 352 64 335Z',x:94,y:319},
  {name:'Évora',label:'Évora',d:'M124 287 159 275 177 308 215 295 218 337 185 357 145 348 127 323Z',x:171,y:324},
  {name:'Beja',label:'Beja',d:'M108 352 127 323 145 348 185 357 218 337 221 384 199 410 151 423 103 409 80 386 80 352Z',x:152,y:382},
  {name:'Faro',label:'Faro',d:'M80 386 103 409 151 423 199 410 191 439 160 452 114 447 78 429 69 407Z',x:135,y:435},
  {name:'Açores',label:'Açores',d:'M5 31 20 24 29 32 19 39ZM25 50 40 41 46 48 37 57ZM5 66 18 58 26 65 15 73Z',x:27,y:85},
  {name:'Madeira',label:'Madeira',d:'M16 356 44 345 54 354 39 366 18 369Z',x:34,y:384},
]
export default function PortugalArenaMap({cards,selected,onSelect}:{cards:DistrictCardData[];selected:string;onSelect:(district:string)=>void}) {
  const byName = new Map(cards.map(c=>[c.name,c]))
  return <svg className={styles.map} viewBox="0 0 250 465" aria-label="Mapa tático estilizado de Portugal, seleciona um distrito ou região">
    <defs>
      <linearGradient id="territoryNormal" x2="100%" y2="100%"><stop stopColor="#154538"/><stop offset="1" stopColor="#09241f"/></linearGradient>
      <linearGradient id="territoryGold" x2="100%" y2="100%"><stop stopColor="#ffe99b"/><stop offset=".5" stopColor="#bd8132"/><stop offset="1" stopColor="#694515"/></linearGradient>
      <linearGradient id="territorySelected" x2="0%" y2="100%"><stop stopColor="#8cffe0"/><stop offset="1" stopColor="#0d9178"/></linearGradient>
    </defs>
    <g transform="translate(0 6)" opacity=".8" aria-hidden="true">{districts.map(d=><path key={d.name} d={d.d} fill="#071510" stroke="#674b26" strokeWidth="1.8"/>)}</g>
    {districts.map(d=>{
      const c=byName.get(d.name), current=selected===d.name, leader=c?.pos===1
      return <g key={d.name} role="button" tabIndex={0} aria-pressed={current}
        aria-label={d.name+(c?.pos ? ', posição '+c.pos : '')}
        className={styles.territory} onClick={()=>onSelect(d.name)}
        onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(d.name)}}}>
        <path d={d.d} fill={current?'url(#territorySelected)':leader?'url(#territoryGold)':c?.totalXp?'url(#territoryNormal)':'#172925'} stroke={current?'#b4ffe5':leader?'#fff0a0':'#719788'} strokeWidth={current?2:1.1}/>
        <text x={d.x} y={d.y} dy=".32em" textAnchor="middle" fill={current||leader?'#0c241b':'#d7e5d9'} fontWeight="800" fontSize="8.8" pointerEvents="none">{d.label}</text>
      </g>
    })}
  </svg>
}
