'use client'
import React,{useEffect,useRef} from 'react'
import {getMeritArena,meritPoster,meritStage,type MeritArenaDesign} from '@/lib/merit-arenas'
import {buildMeritScene,renderMeritArena,type MeritScene} from '@/lib/merit-arena-engine'
import {getGamePreference,GAME_PREFERENCES_EVENT} from '@/lib/game-preferences'
import styles from './merit-arena-scene.module.css'

/** One shared renderer for every merit arena, gallery, inventory and real match.
 * Pause offscreen and in a hidden tab; keep a faithful 3D-rendered poster as the
 * first frame and as an accessible fallback on severely constrained devices. */
export function MeritArenaScene({arena,mode='gallery',paused=false,feedback='idle',label=true}:{
  arena:string|MeritArenaDesign;mode?:'gallery'|'match'|'compact';paused?:boolean;feedback?:string;label?:boolean
}){
  const design=typeof arena==='string'?getMeritArena(arena):arena
  const root=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null)
  const feedbackRef=useRef(feedback);feedbackRef.current=feedback
  const pausedRef=useRef(paused);pausedRef.current=paused
  const wake=useRef<()=>void>(()=>{})
  useEffect(()=>{wake.current()},[paused,feedback])
  useEffect(()=>{
    const hostEl=root.current,canvasEl=canvas.current
    if(!hostEl||!canvasEl||!design)return
    const host:HTMLDivElement=hostEl,node:HTMLCanvasElement=canvasEl,config:MeritArenaDesign=design
    const context=node.getContext('2d',{alpha:false})
    if(!context)return
    const ctx:CanvasRenderingContext2D=context
    let disposed=false,visible=false,raf=0,scene:MeritScene|undefined,photo:HTMLImageElement|null=null
    let last=0,elapsed=1.15,lastFrameCost=0,width=0,height=0,scale=1,dirty=true,loading=false
    const media=window.matchMedia('(prefers-reduced-motion: reduce)')
    let reduced=media.matches||getGamePreference('reducedMotion')
    const onPreference=()=>{reduced=media.matches||getGamePreference('reducedMotion');dirty=true;run()}
    const load=()=>{
      if(photo||loading)return
      loading=true
      const im=new Image()
      im.decoding='async'
      im.onload=()=>{if(disposed)return;photo=im;loading=false;dirty=true;run()}
      im.onerror=()=>{loading=false;if(!disposed){host.dataset.engine='poster';stop()}}
      im.src=meritStage(config)
    }
    function stop(){if(raf)cancelAnimationFrame(raf);raf=0;last=0;host.dataset.running='false'}
    function measure(){
      const box=host.getBoundingClientRect()
      const newW=Math.max(1,Math.round(box.width)),newH=Math.max(1,Math.round(box.height))
      const newScale=Math.min(window.devicePixelRatio||1,mode==='match'?1.5:1.35,Math.sqrt(1000000/(newW*newH)))
      if(width!==newW||height!==newH||scale!==newScale){
        width=newW;height=newH;scale=newScale
        node.width=Math.max(1,Math.round(width*scale));node.height=Math.max(1,Math.round(height*scale))
        dirty=true
      }
    }
    function frame(now:number){
      raf=0
      if(disposed||!visible||document.hidden||pausedRef.current){stop();return}
      if(!photo){load();return}
      measure()
      // Compact cards use a lower render rate. A slow device automatically
      // reduces the rate rather than blocking questions, timers or scrolling.
      const base=mode==='match'?34:mode==='compact'?100:66
      const interval=Math.min(180,Math.max(base,lastFrameCost*1.35))
      if(dirty||(!reduced&&now-last>=interval)){
        const start=performance.now()
        if(!scene)scene=buildMeritScene(config)
        if(last&&!reduced)elapsed+=Math.min(.2,(now-last)/1000)
        ctx.setTransform(scale,0,0,scale,0,0)
        try{
          renderMeritArena(ctx,width,height,scene,config,elapsed,photo,{match:mode==='match',reduced,feedback:feedbackRef.current})
          host.dataset.engine='live';host.dataset.frame=String(Number(host.dataset.frame||0)+1)
          host.dataset.running=String(!reduced)
          lastFrameCost=lastFrameCost*.6+(performance.now()-start)*.4;last=now;dirty=false
        }catch(error){host.dataset.engine='poster';stop();return}
      }
      if(!reduced)raf=requestAnimationFrame(frame)
    }
    function run(){
      if(disposed||!visible||document.hidden||pausedRef.current){stop();return}
      load()
      if(photo&&!raf){dirty=true;raf=requestAnimationFrame(frame)}
    }
    wake.current=()=>{dirty=true;run()}
    const intersection='IntersectionObserver'in window?new IntersectionObserver(entries=>{
      visible=entries.some(e=>e.isIntersecting&&e.intersectionRatio>0)
      if(visible)run();else stop()
    },{threshold:0.01}):null
    if(intersection)intersection.observe(host);else{visible=true;run()}
    const resize='ResizeObserver'in window?new ResizeObserver(()=>{dirty=true;run()}):null
    resize?.observe(host)
    document.addEventListener('visibilitychange',run)
    window.addEventListener('resize',run)
    media.addEventListener?.('change',onPreference)
    window.addEventListener(GAME_PREFERENCES_EVENT,onPreference)
    return()=>{disposed=true;stop();intersection?.disconnect();resize?.disconnect();document.removeEventListener('visibilitychange',run);window.removeEventListener('resize',run);media.removeEventListener?.('change',onPreference);window.removeEventListener(GAME_PREFERENCES_EVENT,onPreference);wake.current=()=>{}}
  },[design,mode])
  if(!design)return null
  return <div ref={root} className={styles.scene} data-merit-arena={design.slug} data-mode={mode} data-engine="poster" data-running="false" style={{'--merit-primary':design.primary,'--merit-secondary':design.secondary,'--merit-ambient':design.ambient} as React.CSSProperties} aria-label={mode==='match'?undefined:design.chapter+' · '+design.effect} aria-hidden={mode==='match'?true:undefined}>
    <img className={styles.poster} src={meritPoster(design.slug)} alt="" loading={mode==='match'?'eager':'lazy'} decoding="async" draggable={false} onError={e=>{if(!e.currentTarget.dataset.fallback){e.currentTarget.dataset.fallback='true';e.currentTarget.src=meritStage(design)}}}/>
    <canvas ref={canvas} className={styles.canvas} aria-hidden="true"/>
    {mode!=='match'&&label&&<><span className={styles.liveBadge}><i/> 3D VIVO</span><div className={styles.legend}><span>RECOMPENSA EXCLUSIVA</span><strong>{design.chapter}</strong></div></>}
  </div>
}
