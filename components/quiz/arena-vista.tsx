'use client'
import React from 'react'
import { getArenaPresentation } from '@/lib/arena-presentation'
import styles from './match-arena.module.css'

/** Full-screen set, not a photograph in a card. In portrait, the uncropped
 * panoramic projection blends into the same full-bleed scenery below the desk. */
export function ArenaAtmosphere({path,embedded=false}: {path?:string;embedded?:boolean}) {
  const arena = getArenaPresentation(path)
  const fallback = (e:React.SyntheticEvent<HTMLImageElement>) => {
    if (!e.currentTarget.dataset.fallback) { e.currentTarget.dataset.fallback='true'; e.currentTarget.src=arena.original }
  }
  return <div className={styles.scenery} style={arena.style} data-portrait={arena.portrait} data-embedded={embedded} aria-hidden="true">
    <img key={arena.stage} className={styles.backdrop} src={arena.stage} alt="" decoding="async" fetchPriority="high" onError={fallback} draggable={false}/>
    {!arena.portrait && <img key={`${arena.stage}-panorama`} className={styles.panorama} src={arena.stage} alt="" decoding="async" onError={fallback} draggable={false}/>}
    <div className={styles.atmosphere}/>
    <div className={styles.edgeLights}/>
    <div className={styles.studioRim}/>
  </div>
}

/** Full-art gallery view, used only for the catalogue and cinematic introduction. */
export function ArenaVista({path,name,compact=false}: {path?:string;name:string;compact?:boolean}) {
  const arena = getArenaPresentation(path)
  return <figure className={styles.vista} data-compact={compact} data-portrait={arena.portrait}
    style={arena.style} aria-label={`Arena ${name}`}>
    <div className={styles.vistaAmbient} aria-hidden="true"/>
    <img key={arena.stage} className={styles.vistaArt} src={arena.stage} alt={name}
      loading="eager" fetchPriority="high" decoding="async" draggable={false}
      onError={e => { if (!e.currentTarget.dataset.fallback) { e.currentTarget.dataset.fallback='true'; e.currentTarget.src=arena.original } }}/>
  </figure>
}
