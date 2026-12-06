'use client'
import React, { useState } from 'react'
import { ArenaAtmosphere } from './arena-vista'
import { AnswerOption } from './answer-option'
import { getArenaPresentation } from '@/lib/arena-presentation'
import styles from './match-arena.module.css'

/** Shop simulation: real arena artwork and answer treatment. No match/XP/stock writes. */
export function ArenaGamePreview({path,name}:{path?:string;name:string}) {
  const [selected,setSelected]=useState<string|null>(null)
  const arena=getArenaPresentation(path)
  return <section className={styles.previewStage} style={arena.style} aria-label="Simulação da arena, sem pontuação real">
    <ArenaAtmosphere path={path} embedded/>
    <div className={styles.arenaDeck}>
      <div className={styles.arenaTitle}><span className={styles.eyebrow}>Simulação de partida</span><b>{name}</b></div>
      <span className={styles.previewBadge}>TESTE GRATUITO</span>
    </div>
    <div className={styles.stageSpace} aria-hidden="true"/>
    <div className={styles.questionCard} data-feedback={selected?selected==='A'?'correct':'wrong':'idle'}>
      <div className={styles.questionMeta}><span>CONHECE PORTUGAL</span><span>DEMONSTRAÇÃO</span></div>
      <div className={styles.questionBody}><h1>Qual é a capital de Portugal?</h1></div>
    </div>
    <div className={styles.options}>
      {(['Lisboa','Porto','Coimbra','Braga'] as const).map((text,index)=>{
        const key=(['A','B','C','D'] as const)[index]
        return <AnswerOption key={key} optionKey={key} text={text} state={selected===null?'idle':key==='A'?'correct':key===selected?'wrong':'muted'} isSelected={key===selected} disabled={selected!==null} onSelect={()=>setSelected(key)}/>
      })}
    </div>
    <div className={styles.previewNotice}>
      <span aria-live="polite">{selected===null?'Experimenta o cenário antes de escolher.':selected==='A'?'Resposta certa!':'A resposta correta é Lisboa.'}</span>
      {selected && <button type="button" className={styles.action} onClick={()=>setSelected(null)}>Repetir</button>}
    </div>
  </section>
}
