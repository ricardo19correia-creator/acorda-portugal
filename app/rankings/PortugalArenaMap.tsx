'use client'

import { formatPosition } from '@/lib/format-position'
import React, { useEffect, useState } from 'react'
import { Compass, Layers, MapPin, Mountain, ScanLine } from 'lucide-react'
import type { DistrictCardData } from '@/lib/rankings'
import geography from './portugal-territories.json'
import { amount } from './arena-data'
import styles from './ranking-arena.module.css'

type MapView = 'all' | 'mainland' | 'azores' | 'madeira'
type MapProps = {cards: DistrictCardData[]; selected: string; home?: string; onSelect: (district: string) => void; partial?:boolean}
type Piece = {name:string;d:string}
const atlas = '/images/ranking/territorial-atlas-v2.webp'
const views = [{id:'all',label:'Portugal'},{id:'mainland',label:'Continente'},{id:'azores',label:'Açores'},{id:'madeira',label:'Madeira'}] as const
const regions = ['Açores','Madeira']
const azoresGroups = [
  {name:'Ocidental',box:'13 56 154 73',pieces:geography.azores.filter(p=>/Flores|Corvo/.test(p.name))},
  {name:'Central',box:'13 155 156 67',pieces:geography.azores.filter(p=>/Terceira|Graciosa|Jorge|Pico|Faial/.test(p.name))},
  {name:'Oriental',box:'13 244 156 71',pieces:geography.azores.filter(p=>/Maria|Miguel/.test(p.name))},
]
const madeiraNorth = geography.madeira[0].d.match(/M[^Z]+Z/g)||[]
// The three groups have disjoint geographic bounds in the CAOP inset.
const madeiraPieces:Piece[]=[
  {name:'Ilha da Madeira',d:madeiraNorth.filter(r=>Number(r.match(/^M([\d.]+)/)?.[1])<110).join('')},
  {name:'Porto Santo',d:madeiraNorth.filter(r=>Number(r.match(/^M([\d.]+)/)?.[1])>=120).join('')},
  {name:'Desertas',d:madeiraNorth.filter(r=>{const x=Number(r.match(/^M([\d.]+)/)?.[1]);return x>=110&&x<120}).join('')},
  geography.madeira[1],
]
const madeiraGroups=[
  {name:'Madeira e Porto Santo',box:'38 352 108 83',pieces:madeiraPieces.slice(0,3)},
  {name:'Ilhas Selvagens',box:'98 443 63 45',pieces:madeiraPieces.slice(3)},
]
function shortIsland(n:string){return n.replace(/^Ilha (d[aoe]s? )?/,'')}
function keyboard(e:React.KeyboardEvent<SVGGElement>,action:()=>void){if(e.key==='Enter'||e.key===' '){e.preventDefault();action()}}
function marker(d:{x:number;y:number},rank:number,home:boolean) {
  return <g transform={`translate(${d.x} ${d.y-11})`} pointerEvents="none" aria-hidden="true">
    {home&&<><circle r="8" fill="#30dfbb" opacity=".22" className={styles.atlasPulse}/><circle r="4.3" fill="#4ef9db" stroke="#09201f" strokeWidth="1.5"/></>}
    {!home&&rank>0&&rank<=3&&<><path d="M-7 -4L-4 -1 0 -6 4 -1 7 -4 5 4H-5Z" fill={rank===1?'#ffe098':rank===2?'#d1e4eb':'#d69d76'} stroke="#12201b" strokeWidth=".7"/><path d="M-5 5H5" stroke="#081b20" strokeWidth="1"/></>}
  </g>
}
export default function PortugalArenaMap({cards,selected,home,onSelect,partial}:MapProps) {
  const [view,setView]=useState<MapView>('all')
  const [layer,setLayer]=useState<'influence'|'terrain'>('influence')
  const [island,setIsland]=useState('')
  const byName=new Map(cards.map(c=>[c.name,c]))
  const maxXp=Math.max(1,...cards.map(c=>c.totalXp))
  const current=byName.get(selected)
  const rank=(name:string)=>byName.get(name)?.pos||0
  useEffect(()=>{
    // External selection (territory list / own territory) must never be invisible.
    if(view==='mainland'&&regions.includes(selected)){setIsland('');setView(selected==='Açores'?'azores':'madeira')}
    else if(view==='azores'&&selected!=='Açores'){setIsland('');setView(selected==='Madeira'?'madeira':'all')}
    else if(view==='madeira'&&selected!=='Madeira'){setIsland('');setView(selected==='Açores'?'azores':'all')}
  },[selected,view])
  const changeView=(next:MapView)=>{
    setIsland('');setView(next)
    if(next==='azores')onSelect('Açores')
    if(next==='madeira')onSelect('Madeira')
    if(next==='mainland'&&regions.includes(selected))onSelect(cards.find(c=>c.name===home&&!regions.includes(c.name))?.name||cards.find(c=>!regions.includes(c.name))?.name||'Lisboa')
  }
  const appearance=(name:string)=>{
    const card=byName.get(name)
    const active=selected===name
    const leading=card?.pos===1
    const power=(card?.totalXp||0)/maxXp
    const color=active?'#63ffe3':leading?'#ffcf64':card?.pos===2?'#d4e4e6':card?.pos===3?'#d99c67':power>0?'#77d6a1':'#c3be91'
    return {fill:layer==='terrain'?(active?'#40eac227':'transparent'):active?'#48e2b83b':leading?'#f8b84945':power>0?`rgba(33,221,157,${.04+.28*Math.sqrt(power)})`:'#071b2370',stroke:color,strokeOpacity:active||leading?1:layer==='terrain'?.8:.75,strokeWidth:active?1.7:leading?1.4:.75}
  }
  const regionSelect=(name:string)=>{setIsland('');onSelect(name);setView(name==='Açores'?'azores':'madeira')}
  const islandRegion=view==='azores'?'Açores':'Madeira'
  const groups=view==='azores'?azoresGroups:madeiraGroups
  const chooseIsland=(name:string)=>{setIsland(name);onSelect(islandRegion)}
  const islandZoom=view==='azores'||view==='madeira'
  const mapBox=view==='mainland'?'177 16 283 482':'0 0 460 510'
  return <div className={styles.atlasFrame}>
    <div className={styles.atlasToolbar}>
      <div className={styles.atlasMode}><Compass size={15}/><span>ATLAS DE CONQUISTA</span></div>{home&&selected!==home&&<button type="button" className={styles.atlasLayer} aria-label="Ver o meu território no mapa" onClick={()=>onSelect(home)}><MapPin size={13}/> A minha terra</button>}
      <button type="button" className={styles.atlasLayer} aria-pressed={layer==='terrain'} onClick={()=>setLayer(v=>v==='terrain'?'influence':'terrain')} title="Alternar camada do mapa">{layer==='influence'?<Layers size={13}/>:<Mountain size={13}/>} {layer==='influence'?'Influência':'Relevo'}</button>
    </div>
    <div className={styles.atlasViews} aria-label="Explorar o mapa">
      {views.map(v=><button type="button" key={v.id} aria-pressed={view===v.id} onClick={()=>changeView(v.id)}>{v.label}</button>)}
    </div>
    {!islandZoom?<div className={styles.atlasCanvas}>
      <svg className={styles.atlasMap} viewBox={mapBox} style={{aspectRatio:view==='all'?'460/510':'283/482'}} aria-label="Mapa interativo de Portugal com limites CAOP 2025">
        <g fill="#35543d" aria-hidden="true">{[...geography.mainland,...geography.azores,...geography.madeira].map(p=><path key={p.name} d={p.d} fillRule="evenodd"/>)}</g>
        <image href={atlas} width="460" height="510" preserveAspectRatio="none" aria-hidden="true"/>
        <g aria-hidden="true" fill="#b5dfd4" fontSize="8.5" letterSpacing="2.3" opacity=".72">
          <text x="185" y="426" transform="rotate(-90 185 426)">OCEANO ATLÂNTICO</text>
          <text x="439" y="268" transform="rotate(90 439 268)">ESPANHA</text>
        </g>
        <g aria-hidden="true" transform="translate(432 40)" fill="#f3d9a2" stroke="#e4d7b4" strokeWidth=".7"><circle r="12" fill="#061a24" opacity=".7"/><text y="-15" textAnchor="middle" fontSize="8" stroke="none">N</text><path d="M0 -10 3 2 0 0 -3 2Z"/><path d="M0 0V10M-9 0H9" opacity=".7"/></g>
        {geography.mainland.map(d=>{
          const c=byName.get(d.name),active=selected===d.name
          return <g key={d.name} role="button" tabIndex={0} aria-pressed={active} aria-label={d.name+(c?.pos?', posição '+c.pos:'')+(home===d.name?', o teu território':'')} onClick={()=>onSelect(d.name)} onKeyDown={e=>keyboard(e,()=>onSelect(d.name))} className={styles.atlasTerritory}>
            <title>{d.name} · {amount(c?.totalXp||0)} XP</title>
            <path d={d.d} {...appearance(d.name)} fillRule="evenodd" strokeLinejoin="round"/>
            {marker(d,rank(d.name),home===d.name)}
            <text x={d.x} y={d.y} dy=".32em" textAnchor="middle" className={styles.atlasDistrictLabel} data-highlight={active?'selected':rank(d.name)===1?'leader':undefined}>{d.label}</text>
          </g>
        })}
        {geography.mainland.filter(d=>selected===d.name||rank(d.name)===1).map(d=><path key={d.name} d={d.d} fill="none" fillRule="evenodd" stroke={selected===d.name?'#8affdf':'#ffe19a'} strokeWidth={selected===d.name?1.9:1.55} strokeLinejoin="round" pointerEvents="none" aria-hidden="true" className={selected===d.name?styles.atlasSelected:styles.atlasChampion}/>)}
        {view==='all'&&[
          {name:'Açores',pieces:geography.azores,rect:[9,36,163,286],labelY:51},
          {name:'Madeira',pieces:geography.madeira,rect:[9,334,163,161],labelY:351},
        ].map(({name,pieces,rect:[x,y,w,h],labelY})=><g key={name} role="button" tabIndex={0} aria-label={`Explorar ${name}${rank(name)?', posição '+rank(name):''}`} aria-pressed={selected===name} onClick={()=>regionSelect(name)} onKeyDown={e=>keyboard(e,()=>regionSelect(name))} className={styles.atlasTerritory}>
          <title>{name} · {amount(byName.get(name)?.totalXp||0)} XP</title>
          <rect x={x} y={y} width={w} height={h} rx="6" fill="#041820" fillOpacity=".15" stroke={selected===name?'#a1ffe3':rank(name)===1?'#ffe098':'#99b7aa'} strokeWidth={selected===name?1.8:.7} strokeOpacity=".8"/>
          <rect x={x+2} y={y+2} width={w-4} height="22" rx="4" fill="#051c23" opacity=".92"/>
          <text x={x+9} y={labelY} className={styles.atlasIslandTitle}>{name.toUpperCase()}</text>
          <text x={x+w-9} y={labelY} textAnchor="end" className={styles.atlasIslandRank}>{home===name?'TU':formatPosition(rank(name))}</text>
          {pieces.map(p=><path key={p.name} d={p.d} {...appearance(name)} fillRule="evenodd" strokeWidth={selected===name?1.2:.8}/>)}
          <g className={styles.atlasIslandGroup} pointerEvents="none">
            {name==='Açores'?<><text x="19" y="133">OCIDENTAL</text><path d="M19 141H162"/><text x="19" y="232">CENTRAL</text><path d="M19 240H162"/><text x="19" y="304">ORIENTAL</text></>:<><text x="19" y="437">MADEIRA · PORTO SANTO</text><path d="M19 443H162"/><text x="19" y="474">SELVAGENS</text></>}
          </g>
        </g>)}
      </svg>
      <div className={styles.atlasScan} aria-hidden="true"/>
      <div className={styles.atlasOverlay}><ScanLine size={12}/><span>{view==='all'?'20 TERRITÓRIOS':'18 DISTRITOS'}</span><span>{partial?'VISTA PARCIAL': 'XP ACUMULADO'}</span></div>
    </div>:<div className={styles.archipelagoView}>
      <div className={styles.archipelagoHeading}><div><span>REGIÃO AUTÓNOMA</span><strong>{islandRegion}</strong></div><b>{formatPosition(rank(islandRegion))} <small>{partial?'POS. PARCIAL':'NACIONAL'}</small></b></div>
      {groups.map(g=><div key={g.name} className={styles.islandGroupCard}>
        <div className={styles.islandGroupHeading}><span>{g.name}</span><small>{g.pieces.length} {g.pieces.length===1?'grupo':'ilhas / grupos'}</small></div>
        <svg viewBox={g.box} aria-label={`${islandRegion} — ${g.name}`} className={styles.islandZoomMap}>
          <image href={atlas} width="460" height="510" preserveAspectRatio="none" aria-hidden="true"/>
          {g.pieces.map(p=><g key={p.name} role="button" aria-label={p.name} aria-pressed={island===p.name} tabIndex={0} onClick={()=>chooseIsland(p.name)} onKeyDown={e=>keyboard(e,()=>chooseIsland(p.name))} className={styles.atlasTerritory}><title>{p.name}</title><path d={p.d} fill={island===p.name?'#61e4bc4d':'#4c996926'} fillRule="evenodd" stroke={island===p.name?'#9dffe7':'#ead5a3'} strokeWidth={island===p.name?1.2:.65}/></g>)}
        </svg>
        <div className={styles.islandChips}>{g.pieces.map(p=><button type="button" key={p.name} aria-pressed={island===p.name} onClick={()=>chooseIsland(p.name)}>{shortIsland(p.name)}</button>)}</div>
      </div>)}
      <p className={styles.islandStatus} aria-live="polite"><MapPin size={15}/><span>{island?<><strong>{island}</strong> · </>:null}A classificação é da região autónoma, não de cada ilha.</span></p>
    </div>}
    <div className={styles.atlasReadout} aria-live="polite"><MapPin size={17}/><div><span>{selected===home?'O TEU TERRITÓRIO':'TERRITÓRIO SELECIONADO'}</span><strong>{selected}</strong></div><div><span>{current?.pos?'POSIÇÃO':'SEM XP'}</span><strong>{formatPosition(current?.pos)}</strong></div><div><span>XP DO TERRITÓRIO</span><strong>{amount(current?.totalXp||0)}</strong></div></div>
    <div className={styles.atlasLegend}><span><i data-color="gold"/> 1.º lugar</span><span><i data-color="mint"/> Selecionado</span><span><i data-color="green"/> Com XP</span><span><i data-color="dark"/> Sem XP</span></div>
  </div>
}
