'use client'
import React,{useEffect,useRef} from 'react'
import {getMeritArena,meritPoster,meritDepth,meritStage,type MeritArenaDesign} from '@/lib/merit-arenas'
import {createCinematicRenderer} from '@/lib/merit-cinematic-engine'
import {getGamePreference,GAME_PREFERENCES_EVENT} from '@/lib/game-preferences'
import styles from './merit-arena-scene.module.css'

let activeContexts=0
const waiting=new Set<()=>void>()
function decoded(src:string){return new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.decoding='async';img.onload=()=>resolve(img);img.onerror=reject;img.src=src})}
/** Shared cinematic engine for every earned arena. All real game states use the
 * same shaded stage and its measured depth. Offscreen contexts are disposed,
 * not merely paused, so browsing the whole collection remains lightweight. */
export function MeritArenaScene({arena,mode='gallery',paused=false,feedback='idle',label=true}:{
  arena:string|MeritArenaDesign;mode?:'gallery'|'match'|'compact';paused?:boolean;feedback?:string;label?:boolean
}){
  const design=typeof arena==='string'?getMeritArena(arena):arena
  const root=useRef<HTMLDivElement>(null),surface=useRef<HTMLDivElement>(null)
  const feedbackRef=useRef(feedback);feedbackRef.current=feedback
  const pausedRef=useRef(paused);pausedRef.current=paused
  const wake=useRef<()=>void>(()=>{})
  useEffect(()=>{wake.current()},[paused,feedback])
  useEffect(()=>{
    if(!root.current||!surface.current||!design)return
    const host=root.current,layer=surface.current,config=design
    let disposed=false,visible=false,raf=0,renderer:ReturnType<typeof createCinematicRenderer>|null=null,canvas:HTMLCanvasElement|null=null
    let epoch=0,loading=false,failed=false,allocated=false,elapsed=2,previous=0,last=0,dirty=true,feedbackValue=0
    const media=window.matchMedia('(prefers-reduced-motion: reduce)')
    let reduced=media.matches||getGamePreference('reducedMotion')
    function pauseFrame(){if(raf)cancelAnimationFrame(raf);raf=0;last=0;previous=0;host.dataset.running='false'}
    function release(){
      epoch++;loading=false;pauseFrame();waiting.delete(run)
      if(renderer){try{renderer.dispose()}catch{} renderer=null}
      if(canvas){canvas.remove();canvas=null}
      if(allocated){allocated=false;activeContexts=Math.max(0,activeContexts-1);queueMicrotask(()=>waiting.forEach(fn=>fn()))}
      host.dataset.engine='poster'
    }
    function fallback(){
      host.dataset.engine='fallback'
      host.dataset.running=String(visible&&!pausedRef.current&&!reduced&&!document.hidden)
    }
    function measure(){
      if(!canvas)return
      const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight)
      const cap=mode==='compact'?150000:mode==='match'?1000000:580000
      const scale=Math.min(devicePixelRatio||1,mode==='compact'?1:1.55,Math.sqrt(cap/(w*h)))
      const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale))
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;dirty=true}
    }
    function frame(now:number){
      raf=0
      if(disposed||!visible||document.hidden||pausedRef.current||reduced){release();return}
      if(!renderer||!canvas)return
      const interval=mode==='match'?32:mode==='compact'?95:48
      if(!last||now-last>=interval||dirty){
        measure()
        const delta=previous?Math.min(.16,(now-previous)/1000):0
        elapsed+=delta;previous=now;last=now
        const target=feedbackRef.current==='correct'?1:feedbackRef.current==='locked'?.28:0
        feedbackValue+=(target-feedbackValue)*Math.min(1,.15+delta*3.5)
        try{
          renderer.draw(elapsed,mode==='match'&&canvas.height>canvas.width,feedbackValue,false,mode==='compact')
          host.dataset.engine='live';host.dataset.frame=String(Number(host.dataset.frame||0)+1);host.dataset.running='true'
          dirty=false
        }catch{failed=true;release();fallback();return}
      }
      raf=requestAnimationFrame(frame)
    }
    async function init(){
      if(loading||renderer||failed||disposed)return
      const maximum=mode==='match'?5:mode==='compact'?2:4
      if(activeContexts>=maximum){waiting.add(run);fallback();return}
      waiting.delete(run);loading=true;allocated=true;activeContexts++
      const generation=++epoch
      try{
        const [art,depth]=await Promise.all([decoded(meritPoster(config.slug)),decoded(meritDepth(config.slug))])
        if(disposed||generation!==epoch)return
        if(!visible||pausedRef.current||document.hidden||reduced){release();return}
        const node=document.createElement('canvas');node.className=styles.canvas;node.setAttribute('aria-hidden','true');canvas=node;layer.appendChild(node)
        measure()
        renderer=createCinematicRenderer(node,art,depth,config)
        loading=false;dirty=true;raf=requestAnimationFrame(frame)
      }catch{if(generation===epoch&&!disposed){failed=true;release();fallback()}}
    }
    function run(){
      if(disposed)return
      if(!visible||document.hidden||pausedRef.current||reduced){release();return}
      if(failed){fallback();return}
      if(!renderer){void init();return}
      dirty=true;if(!raf)raf=requestAnimationFrame(frame)
    }
    wake.current=run
    const onPreference=()=>{reduced=media.matches||getGamePreference('reducedMotion');run()}
    const observer='IntersectionObserver'in window?new IntersectionObserver(es=>{visible=es.some(e=>e.isIntersecting&&e.intersectionRatio>.005);run()},{threshold:.006}):null
    if(observer)observer.observe(host);else{visible=true;run()}
    const ro='ResizeObserver'in window?new ResizeObserver(()=>{dirty=true;run()}):null;ro?.observe(host)
    document.addEventListener('visibilitychange',run);window.addEventListener('resize',run);media.addEventListener?.('change',onPreference);window.addEventListener(GAME_PREFERENCES_EVENT,onPreference)
    return()=>{disposed=true;observer?.disconnect();ro?.disconnect();release();document.removeEventListener('visibilitychange',run);window.removeEventListener('resize',run);media.removeEventListener?.('change',onPreference);window.removeEventListener(GAME_PREFERENCES_EVENT,onPreference);wake.current=()=>{}}
  },[design,mode])
  if(!design)return null
  return <div ref={root} className={styles.scene} data-merit-arena={design.slug} data-cinematic-version="2" data-mode={mode} data-engine="poster" data-running="false" style={{'--merit-primary':design.primary,'--merit-secondary':design.secondary,'--merit-ambient':design.ambient} as React.CSSProperties} aria-label={mode==='match'?undefined:design.chapter+' · '+design.effect} aria-hidden={mode==='match'?true:undefined}>
    <img className={styles.poster} src={meritPoster(design.slug)} alt="" loading={mode==='match'?'eager':'lazy'} decoding="async" draggable={false} onError={e=>{if(!e.currentTarget.dataset.fallback){e.currentTarget.dataset.fallback='true';e.currentTarget.src=meritStage(design)}}}/>
    <div ref={surface} className={styles.surface} aria-hidden="true"/>
    <div className={styles.fallbackLight} aria-hidden="true"/>
    {mode!=='match'&&label&&<><span className={styles.liveBadge}><i/> CINEMÁTICA</span><div className={styles.legend}><span>{design.slug==='trono'?'RECOMPENSA SUPREMA':'RECOMPENSA EXCLUSIVA'}</span><strong>{design.chapter}</strong></div></>}
  </div>
}
