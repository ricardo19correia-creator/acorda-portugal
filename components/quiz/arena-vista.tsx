'use client'
import React from 'react'
import { getArenaPresentation } from '@/lib/arena-presentation'
import styles from './match-arena.module.css'

export function ArenaAtmosphere({path}: {path?:string}) {
  const arena = getArenaPresentation(path)
  return <div className={styles.scenery} style={arena.style} aria-hidden="true">
    <div className={styles.backdrop}/>
    <div className={styles.atmosphere}/>
    <div className={styles.edgeLights}/>
  </div>
}

/** Actual original composition; compact viewport geometry is never object-fit:cover. */
export function ArenaVista({path,name,compact=false}: {path?:string;name:string;compact?:boolean}) {
  const arena = getArenaPresentation(path)
  return <figure className={styles.vista} data-compact={compact} data-portrait={arena.portrait}
    style={arena.style} aria-label={`Arena ${name}`}>
    <div className={styles.vistaAmbient} aria-hidden="true"/>
    <img key={arena.stage} className={styles.vistaArt} src={arena.stage} alt={name}
      loading="eager" fetchPriority="high" decoding="async" draggable={false}
      onError={e => { if (!e.currentTarget.dataset.fallback) { e.currentTarget.dataset.fallback='true'; e.currentTarget.src=arena.original } }}/>
    <div className={styles.vistaFrame} aria-hidden="true"><i/><i/><i/><i/></div>
    <div className={styles.vistaSignature} aria-hidden="true"><span/> ARENA OFICIAL <span/></div>
  </figure>
}
