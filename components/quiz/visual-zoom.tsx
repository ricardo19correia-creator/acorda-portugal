'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './visual-quiz.module.css'

export function VisualZoom({src,seconds}:{src:string;seconds:number}){
  const [open,setOpen]=useState(false)
  const [zoom,setZoom]=useState(1)
  const dialog=useRef<HTMLDialogElement>(null)
  const viewport=useRef<HTMLDivElement>(null)
  const button=useRef<HTMLButtonElement>(null)
  const drag=useRef<{x:number;y:number;left:number;top:number}|null>(null)
  useEffect(()=>{
    const node=dialog.current
    if(open&&node&&!node.open){node.showModal()}
    if(!open&&node?.open){node.close()}
    return ()=>{if(node?.open)node.close()}
  },[open])
  function close(){setOpen(false);setZoom(1);button.current?.focus()}
  function changeZoom(next:number){setZoom(Math.max(1,Math.min(4,next)))}
  useEffect(()=>{
    const el=viewport.current
    if(el){el.scrollLeft=(el.scrollWidth-el.clientWidth)/2;el.scrollTop=(el.scrollHeight-el.clientHeight)/2}
  },[zoom,open])
  return <>
    <button ref={button} type="button" className={styles.zoomTrigger} onClick={()=>{setZoom(1);setOpen(true)}} aria-label="Ampliar imagem do desafio">
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M7.5 10.5h6M10.5 7.5v6"/></svg>
      <span>Ampliar</span>
    </button>
    <dialog ref={dialog} className={styles.zoomDialog} aria-label="Imagem ampliada do desafio" onCancel={e=>{e.preventDefault();close()}}>
      {open&&<>
        <header className={styles.zoomHeader}><strong>DESAFIO VISUAL</strong><span role="timer" aria-label="Tempo restante">{seconds}s</span><button type="button" onClick={close} aria-label="Fechar ampliação" autoFocus>✕</button></header>
        <div ref={viewport} className={styles.zoomViewport} data-zoomed={zoom>1}
          onPointerDown={e=>{if(e.pointerType!=='mouse'||zoom===1||e.button!==0)return;const el=e.currentTarget;drag.current={x:e.clientX,y:e.clientY,left:el.scrollLeft,top:el.scrollTop};el.setPointerCapture(e.pointerId)}}
          onPointerMove={e=>{if(!drag.current)return;const el=e.currentTarget;el.scrollLeft=drag.current.left-(e.clientX-drag.current.x);el.scrollTop=drag.current.top-(e.clientY-drag.current.y)}}
          onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}} onLostPointerCapture={()=>{drag.current=null}}>
          <div className={styles.zoomCanvas} style={{width:zoom*100+'%',height:zoom*100+'%'}}><img src={src} alt="Imagem ampliada para observação" draggable={false}/></div>
        </div>
        <footer className={styles.zoomControls}>
          <button type="button" onClick={()=>changeZoom(zoom-.5)} disabled={zoom<=1} aria-label="Diminuir ampliação">−</button>
          <input type="range" min={1} max={4} step={.5} value={zoom} onChange={e=>changeZoom(Number(e.target.value))} aria-label="Nível de ampliação"/>
          <button type="button" onClick={()=>changeZoom(zoom+.5)} disabled={zoom>=4} aria-label="Aumentar ampliação">+</button>
          <button type="button" onClick={()=>changeZoom(1)} aria-label="Repor tamanho original">{Math.round(zoom*100)}%</button>
        </footer>
        <p className={styles.zoomHint}>Arrasta para explorar · O tempo continua a contar</p>
      </>}
    </dialog>
  </>
}
