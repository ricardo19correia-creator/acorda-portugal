'use client'
import React, { useState, useEffect, useRef } from 'react'
import { ArenaAtmosphere } from './arena-vista'
import { AnswerOption } from './answer-option'
import { StudioFrame } from './studio-frame'
import { MATCH_LOCK_MS } from '@/lib/match-presentation'
import { getArenaPresentation } from '@/lib/arena-presentation'
import styles from './match-arena.module.css'

/** Shop simulation: real arena artwork and answer treatment. No match/XP/stock writes. */
export function ArenaGamePreview({path,name}:{path?:string;name:string}) {
  const [selected,setSelected]=useState<string|null>(null)
  const [revealed,setRevealed]=useState(false)
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null)
  useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current)},[])
  const choose=(key:string)=>{if(timer.current||selected!==null)return;setSelected(key);timer.current=setTimeout(()=>{timer.current=null;setRevealed(true)},MATCH_LOCK_MS)}
  const arena=getArenaPresentation(path)
  return <section className={styles.previewStage} style={arena.style} aria-label="Simulação da arena, sem pontuação real">
    <ArenaAtmosphere path={path} embedded/>
    <div className={styles.arenaDeck}>
      <div className={styles.arenaTitle}><span className={styles.eyebrow}>Simulação de partida</span><b>{name}</b></div>
      <span className={styles.previewBadge}>TESTE GRATUITO</span>
    </div>
    <div className={styles.stageSpace} aria-hidden="true"/>
    <div className={styles.questionCard} data-feedback={revealed?selected==='A'?'correct':'wrong':selected?'locked':'idle'}>
      <StudioFrame/>
      <div className={styles.questionMeta}><span>CONHECE PORTUGAL</span><span>DEMONSTRAÇÃO</span></div>
      <div className={styles.questionBody}><h1>Qual é a capital de Portugal?</h1></div>
    </div>
    <div className={styles.options} data-resolving={selected!==null&&!revealed}>
      {(['Lisboa','Porto','Coimbra','Braga'] as const).map((text,index)=>{
        const key=(['A','B','C','D'] as const)[index]
        return <AnswerOption key={key} optionKey={key} text={text} state={selected===null?'idle':!revealed?key===selected?'selected':'idle':key==='A'?'correct':key===selected?'wrong':'muted'} isSelected={key===selected} disabled={selected!==null} onSelect={()=>choose(key)}/>
      })}
    </div>
    <div className={styles.previewNotice}>
      <span aria-live="polite">{selected===null?'Experimenta o cenário antes de escolher.':!revealed?'Resposta bloqueada · A revelar…':selected==='A'?'Resposta certa!':'A resposta correta é Lisboa.'}</span>
      {revealed && <button type="button" className={styles.action} onClick={()=>{setSelected(null);setRevealed(false)}}>Repetir</button>}
    </div>
  </section>
}
