'use client'

import React, { useId, useState } from 'react'
import type { DistrictCardData } from '@/lib/rankings'
import geography from './portugal-territories.json'
import styles from './ranking-arena.module.css'

type MapProps = {cards: DistrictCardData[]; selected: string; onSelect: (district: string) => void}
const mapViews = [
  {id:'all',label:'Portugal',box:'0 0 460 510',ratio:'460/510'},
  {id:'mainland',label:'Continente',box:'181 0 279 510',ratio:'279/510'},
  {id:'azores',label:'Açores',box:'4 17 177 315',ratio:'177/315'},
  {id:'madeira',label:'Madeira',box:'4 330 177 172',ratio:'177/172'},
] as const
const islands = [
  {name:'Açores', x:9,y:22,w:167,h:305, labelX:20,labelY:40, pieces:geography.azores},
  {name:'Madeira',x:9,y:335,w:167,h:162,labelX:20,labelY:352,pieces:geography.madeira},
]
export default function PortugalArenaMap({cards,selected,onSelect}:MapProps) {
  const [mapView,setMapView] = useState<(typeof mapViews)[number]['id']>('all')
  const view=mapViews.find(v=>v.id===mapView) || mapViews[0]
  const unique = useId().replace(/:/g,'')
  const id = (name:string)=>`${unique}-${name}`
  const fill = (name:string)=>`url(#${id(name)})`
  const byName = new Map(cards.map(c=>[c.name,c]))
  const maxXp = Math.max(1,...cards.map(c=>c.totalXp))
  const status=(name:string)=>{
    const card=byName.get(name)
    return {card,current:selected===name,leader:card?.pos===1,strength:(card?.totalXp||0)/maxXp}
  }
  function appearance(name:string) {
    const {current,leader,strength}=status(name)
    return {fill:fill(current?'selected':leader?'gold':strength>=.1?'strong':strength>0?'active':'idle'),
      stroke:current?'#b8ffe6':leader?'#fff0ae':'#739c80',strokeWidth:current?1.8:leader?1.35:.65}
  }
  function interaction(name:string) {
    const {current,card}=status(name)
    const isIsland=name==='Açores'||name==='Madeira'
    const shown=mapView==='all'||(mapView==='mainland'&&!isIsland)||(mapView==='azores'&&name==='Açores')||(mapView==='madeira'&&name==='Madeira')
    return {
      role:'button',tabIndex:shown?0:-1,'aria-hidden':shown?undefined:true,'aria-pressed':current,
      'aria-label':name+(card?.pos?', posição '+card.pos:''),
      'data-selected':current?'true':undefined,
      'data-leader':card?.pos===1?'true':undefined,
      className:styles.territory,
      onClick:()=>onSelect(name),
      onKeyDown:(e:React.KeyboardEvent<SVGGElement>)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(name)}},
    }
  }
  return <div className={styles.mapFrame}>
    <div className={styles.mapViews} aria-label="Ampliação do mapa">
      {mapViews.map(v=><button type="button" key={v.id} aria-pressed={mapView===v.id} onClick={()=>setMapView(v.id)}>{v.label}</button>)}
    </div>
    <svg className={styles.map} viewBox={view.box} style={{aspectRatio:view.ratio}} aria-label="Mapa de Portugal com limites geográficos CAOP 2025, seleciona um distrito ou região autónoma">
      <defs>
        <radialGradient id={id('sea')} cx="68%" cy="36%" r="80%"><stop stopColor="#17433d"/><stop offset=".54" stopColor="#092c30"/><stop offset="1" stopColor="#06171f"/></radialGradient>
        <linearGradient id={id('idle')} x1="0%" y1="0%" x2="95%" y2="100%"><stop stopColor="#46604a"/><stop offset=".38" stopColor="#274735"/><stop offset="1" stopColor="#152d29"/></linearGradient>
        <linearGradient id={id('active')} x1="0%" y1="0%" x2="90%" y2="100%"><stop stopColor="#59875b"/><stop offset=".43" stopColor="#2c6548"/><stop offset="1" stopColor="#14352c"/></linearGradient>
        <linearGradient id={id('strong')} x1="0%" y1="0%" x2="90%" y2="100%"><stop stopColor="#9cc57a"/><stop offset=".4" stopColor="#519b5b"/><stop offset="1" stopColor="#205c4e"/></linearGradient>
        <linearGradient id={id('gold')} x1="12%" y1="0%" x2="95%" y2="100%"><stop stopColor="#fff4b7"/><stop offset=".34" stopColor="#e9b64f"/><stop offset=".72" stopColor="#b47b25"/><stop offset="1" stopColor="#744a1d"/></linearGradient>
        <linearGradient id={id('selected')} x1="10%" y1="0%" x2="95%" y2="100%"><stop stopColor="#c6ffde"/><stop offset=".33" stopColor="#57dcb4"/><stop offset=".75" stopColor="#168774"/><stop offset="1" stopColor="#125448"/></linearGradient>
        <linearGradient id={id('relief')} x1="0%" y1="0%" x2="100%" y2="100%"><stop stopColor="#b4a56a" stopOpacity=".23"/><stop offset=".25" stopColor="#344c26" stopOpacity=".02"/><stop offset=".55" stopColor="#081d15" stopOpacity=".18"/><stop offset=".8" stopColor="#a5d19c" stopOpacity=".17"/><stop offset="1" stopColor="#061c14" stopOpacity=".12"/></linearGradient>
        <pattern id={id('grid')} width="26" height="26" patternUnits="userSpaceOnUse"><path d="M26 0H0V26" fill="none" stroke="#90d5d4" strokeOpacity=".092" strokeWidth=".55"/><circle cx="0" cy="0" r=".8" fill="#91dcd4" opacity=".19"/></pattern>
        <clipPath id={id('land')}><path d={geography.mainland.map(d=>d.d).join('')} fillRule="evenodd"/></clipPath>
        <pattern id={id('surface')} width="45" height="50" patternUnits="userSpaceOnUse" patternTransform="rotate(-24)"><path d="M-8 8Q16 1 43 12T89 6M-8 15Q16 8 43 19T89 13M-8 23Q16 15 43 27T89 21M-8 35Q16 28 43 39T89 33M-8 43Q16 35 43 47T89 41" fill="none" stroke="#d4e4ae" strokeWidth=".5" strokeOpacity=".15"/></pattern>
      </defs>
      <rect x="0" y="0" width="460" height="510" rx="8" fill={fill('sea')}/>
      <rect x="0" y="0" width="460" height="510" rx="8" fill={fill('grid')}/>
      <g aria-hidden="true" fill="none" stroke="#659c9a" strokeOpacity=".13" strokeWidth=".75">
        <path d="M188 5C159 84 163 156 185 219S166 362 186 505"/>
        <path d="M199 5C170 94 181 161 196 218S180 361 195 505"/>
        <path d="M452 12V497" strokeDasharray="2 7"/>
        {Array.from({length:10},(_,i)=><path key={i} d={`M448 ${12+i*54}h8`}/>)}
      </g>
      <g aria-hidden="true" className={styles.mapTitles}>
        <text x="311" y="15" textAnchor="middle" fill="#efd59d" fontSize="10.5" fontWeight="900" letterSpacing="2">PORTUGAL CONTINENTAL</text>
        <text x="190" y="406" fill="#6ba6a2" opacity=".65" fontSize="8.5" letterSpacing="2.7" transform="rotate(-90 190 406)">OCEANO ATLÂNTICO</text>
        <text x="445" y="273" textAnchor="middle" fill="#a2c3ae" opacity=".48" fontSize="8" letterSpacing="2" transform="rotate(90 445 273)">ESPANHA</text>
        <g transform="translate(431 30)" fill="#d2c68e" stroke="#d2c68e">
          <text y="-5" textAnchor="middle" fontSize="7.5" fontWeight="800" stroke="none">N</text>
          <path d="M0 1 4 14 0 11 -4 14Z" strokeWidth=".5"/><path d="M0 11V21" strokeWidth=".75"/>
        </g>
      </g>
      {/* The land geometry is projected from the licensed CAOP 2025 data.
          The lower layer and illumination give depth without distorting geography. */}
      <g transform="translate(0 5)" aria-hidden="true" className={styles.mapDepth}>
        {geography.mainland.map(d=><path key={d.name} d={d.d} fill="#071c1a" fillRule="evenodd" stroke="#5d7154" strokeWidth="1.5" strokeLinejoin="round"/>)}
      </g>
      <g aria-hidden="true" fill="#162e23" stroke="#d0d5a064" strokeWidth="2.05" strokeLinejoin="round">
        {geography.mainland.map(d=><path key={d.name} d={d.d} fillRule="evenodd"/>)}
      </g>
      {geography.mainland.map(d=>{
        const {current,leader,card}=status(d.name)
        return <g key={d.name} {...interaction(d.name)}>
          <title>{d.name+(card?.pos? ` · #${card.pos}`:'')}</title>
          <path d={d.d} {...appearance(d.name)} strokeLinejoin="round" fillRule="evenodd"/>
          <path className={styles.mapTexture} d={d.d} fill={fill('surface')} fillRule="evenodd" pointerEvents="none"/>
          <text x={d.x} y={d.y} dy=".32em" textAnchor="middle" className={styles.mapDistrictLabel} data-highlight={current||leader?'true':undefined}>{d.label}</text>
        </g>
      })}
      <g clipPath={fill('land')} pointerEvents="none" aria-hidden="true"><rect width="460" height="510" fill={fill('relief')}/></g>
      {/* Selected contour and champion outline are painted last to prevent shared
          district borders from covering their active highlight. */}
      {geography.mainland.filter(d=>status(d.name).current||status(d.name).leader).map(d=>{
        const {current}=status(d.name)
        return <path key={d.name} d={d.d} fill="none" stroke={current?'#b3ffe9':'#ffe6a0'} strokeWidth={current?2.05:1.55} strokeLinejoin="round" className={current?styles.mapSelectedOutline:styles.mapChampionOutline} aria-hidden="true" pointerEvents="none"/>
      })}
      {islands.map(region=>{
        const {current,leader}=status(region.name)
        return <g key={region.name} {...interaction(region.name)}>
          <title>{region.name+' — região autónoma'}</title>
          <rect x={region.x} y={region.y} width={region.w} height={region.h} rx="6" fill={current?'#16433e':'#071e28'} fillOpacity=".85" stroke={current?'#82ffdf':leader?'#f0cb70':'#527c77'} strokeWidth={current?1.6:.8}/>
          <rect x={region.x+3} y={region.y+3} width={region.w-6} height={region.h-6} rx="4" fill="none" stroke="#aed5c9" strokeOpacity=".12"/>
          <text x={region.labelX} y={region.labelY} fill={current?'#adffe6':leader?'#ffe5a0':'#e6d5aa'} fontSize="11" fontWeight="900" letterSpacing="1.8">{region.name.toUpperCase()}</text>
          <text x={region.x+region.w-10} y={region.labelY} textAnchor="end" fill="#91b8ab" fontSize="7.3" fontWeight="700">{region.name==='Açores'?'9 ILHAS':'ARQUIPÉLAGO'}</text>
          <g aria-hidden="true" fill="none" stroke="#779e9c" strokeOpacity=".3" strokeWidth=".6" strokeDasharray="2 3">
            {region.name==='Açores'?<><path d="M18 146H166M18 237H166"/></>:<path d="M18 440H166"/>}
          </g>
          <g transform="translate(0 2.2)" aria-hidden="true">
            {region.pieces.map(p=><path key={p.name} d={p.d} fill="#071712" fillRule="evenodd" stroke="#567e58" strokeWidth="1.2"/>)}
          </g>
          {region.pieces.map(p=><path key={p.name} d={p.d} {...appearance(region.name)} strokeWidth={current?1.1:.7} fillRule="evenodd" strokeLinejoin="round"/>)}
          <g className={styles.islandLabels} aria-hidden="true">
            {region.name==='Açores'?<>
              <text x="19" y="54">GRUPO OCIDENTAL</text><text x="19" y="138" className={styles.islandNames}>Flores • Corvo</text>
              <text x="19" y="156">GRUPO CENTRAL</text><text x="19" y="227" className={styles.islandNames}>Faial • Pico • S. Jorge • Graciosa • Terceira</text>
              <text x="19" y="245">GRUPO ORIENTAL</text><text x="19" y="319" className={styles.islandNames}>São Miguel • Santa Maria</text>
            </>:<>
              <text x="20" y="437" className={styles.islandNames}>Madeira • Porto Santo • Desertas</text>
              <text x="20" y="459">ILHAS</text><text x="20" y="470">SELVAGENS</text>
            </>}
          </g>
        </g>
      })}
    </svg>
    <div className={styles.mapFootnote}><span><i/> LIMITES GEOGRÁFICOS REAIS</span><span>Ilhas ampliadas por grupos</span></div>
  </div>
}
