'use client'
import type {CSSProperties} from 'react'
import {useEffect,useRef,useState} from 'react'
import {MASTER_TITLE_CATALOG,resolveTitle,sanitizeTitleName} from '@/lib/titles'
import {TitleRelicScene} from './TitleRelicScene'
import {titleArt} from '@/lib/title-art'
import styles from './LivingTitle.module.css'
type Theme = readonly [number, number, string, number]
const themes: Record<string,Theme> = {
 portugal:[157,43,'M12 2 21 6v8q-2 6-9 9-7-3-9-9V6z M8 10h8m-4-4v12',0],
 atualidade:[192,214,'M4 5h16v14H4z M7 9h10M7 12h10M7 15h6',1],
 politica:[218,44,'M2 9 12 3 22 9z M5 10v9m5-9v9m4-9v9m5-9v9M2 20h20',2],
 empresas:[43,157,'M3 19V5m0 14h18M6 15l4-5 4 2 7-7m-5 0h5v5',3],
 futebol:[142,77,'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 7l5 4-2 6H9l-2-6z M12 2v5M3 9l4 2m10 0 4-2M6 20l3-3m6 0 3 3',4],
 visual:[195,270,'M2 12q10-14 20 0-10 14-20 0z M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',5],
 'modo-maluco':[304,65,'M12 2 15 8 22 9 17 14 18 21 12 18 6 21 7 14 2 9 9 8z M9 12l2 2 4-4',6],
 historia:[36,11,'M4 21V7l4 3V4h3v3h2V4h3v6l4-3v14z M10 21v-6h4v6',7],
 geografia:[179,212,'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 2q-10 10 0 20 10-10 0-20M2 12h20M4 7h16M4 17h16',0],
 ciencia:[211,285,'M12 2v20M3 7l18 10M3 17 21 7 M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',4],
 'ciencia-tecnologia':[192,260,'M5 5h14v14H5z M9 9h6v6H9z M8 2v3m8-3v3M2 8h3m-3 8h3m14-8h3m-3 8h3M8 19v3m8-3v3',1],
 cultura:[286,35,'M3 5q5-3 9 1 4-4 9-1v15q-5-3-9 1-4-4-9-1z M12 6v15',2],
 musica:[279,323,'M9 18V5l12-3v13M9 8l12-3M5 15a4 3 0 1 0 0 6 4 3 0 0 0 0-6z M17 12a4 3 0 1 0 0 6 4 3 0 0 0 0-6z',5],
 gastronomia:[18,49,'M4 3v7q0 3 3 3t3-3V3M7 3v18M19 3q-5 4-5 10h5v8z',3],
 'cinema-tv':[265,200,'M3 5h18v15H3z M9 9l7 4-7 4z M3 5l5 5m5-5 5 5',6],
 desporto:[14,46,'M7 3h10v7q0 6-5 6t-5-6z M7 6H3v4q0 4 5 4m9-8h4v4q0 4-5 4m-4 2v5m-5 0h10',7],
 curiosidades:[49,187,'M8 8a4 4 0 1 1 6 3.5q-2 1.5-2 4M12 20h.01',6],
 gaming:[271,190,'M6 7h12q4 0 4 8t-6 2l-2-2h-4l-2 2q-6 6-6-2t4-8z M6 10v5m-2.5-2.5h5m8-1h.1m3 3h.1',1],
 mundo:[203,153,'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M4 8l5 2 2-4 5 2-1 5 4 2-4 5-4-3-2-5-5-1',4],
 progressao:[162,46,'M3 20h4v-5h5v-5h5V5h4M16 5h5v5',3],
 competicao:[5,41,'M3 3l7 3 10 13-2 2L5 11z M21 3l-7 3-10 13 2 2 13-10z',7],
 streaks:[15,47,'M12 2q-2 7 4 8l1-4q6 8 3 12-3 6-8 4-8 0-8-7 0-5 8-13z M12 13q-5 5 0 8 5-3 0-8z',3],
 precisao:[178,76,'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',5],
 distrito:[151,46,'M5 22V2m1 1q5-3 8 0t7 0v12q-4 3-7 0t-8 0',0],
 exclusivo:[43,293,'M3 7l4 5 5-9 5 9 4-5-3 13H6z M6 17h12',7],
 conquistas:[42,193,'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',6],
 vip:[48,322,'M3 8l4-5h10l4 5-9 13z M3 8h18M7 3l5 18 5-18',2],
 jornada:[258,43,'M12 2 22 12 12 22 2 12z M12 6v12M6 12h12',4],
 geral:[155,48,'M12 2 21 7v10l-9 5-9-5V7z M8 12l3 3 5-6',0],
}

export function LivingTitle({title,name,preview=false,className='',rarity,category}:{title:string;name?:string;preview?:boolean;className?:string;rarity?:string;category?:string}){
 const item=resolveTitle(title),label=sanitizeTitleName(name||item?.name||title),key=item?.id||title
 const family=category||item?.categoryKey||'geral',rank=rarity||item?.rarity||'Comum'
 const a=titleArt(key,label,family,rank)
 const path=themes[family]?.[2]||themes.geral[2]
 const index=MASTER_TITLE_CATALOG.findIndex(t=>t.id===key)
 const ref=useRef<HTMLSpanElement>(null)
 const [visible,setVisible]=useState(false)
 const [reduced,setReduced]=useState(false)
 useEffect(()=>{const el=ref.current;if(!el)return;const q=window.matchMedia('(prefers-reduced-motion: reduce)');const sync=()=>setReduced(q.matches);sync();q.addEventListener?.('change',sync);const o=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>setVisible(entries[0]?.isIntersecting??false));if(o)o.observe(el);else setVisible(true);return()=>{o?.disconnect();q.removeEventListener?.('change',sync)}},[])
 if(!label)return null
 const style={'--a':a.light,'--b':a.accent,'--shadow':a.dark,'--motion-time':a.duration+'s','--phase':-(a.seed%100)/20+'s','--tilt':a.seed%2?'9deg':'-9deg'} as CSSProperties
 return <span ref={ref} className={[styles.root,preview?styles.preview:styles.compact,className].filter(Boolean).join(' ')} style={style} data-art={a.motif} data-tier={a.tier} data-running={visible&&!reduced?'yes':'no'} data-title-art="relic-v3" title={label+' · '+rank}>
  {preview&&<><span className={styles.environment} aria-hidden="true"/><span className={styles.collection}>ACORDA PORTUGAL <i/> {index>=0?String(index+1).padStart(3,'0'):'RELIQUIA'}</span><span className={styles.relic} aria-hidden="true"><span className={styles.fallback}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"><path d={path}/></svg></span>{visible&&<TitleRelicScene art={a} reduced={reduced}/>}</span></>}
  <span className={styles.insignia}><span className={styles.edge} aria-hidden="true"/><span className={styles.face}><span className={styles.smallSymbol} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={path}/></svg></span><span className={styles.label}>{label}</span>{a.tier>=2&&<span className={styles.jewel} aria-hidden="true"/>}</span></span>
  {preview&&<span className={styles.rank}><span>{rank}</span><span aria-hidden="true">{Array.from({length:a.tier+1},(_,i)=><i key={i}/>)}</span><span>{a.edition}</span></span>}
 </span>
}
