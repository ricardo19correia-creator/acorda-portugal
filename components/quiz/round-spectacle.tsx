import type { CSSProperties } from 'react'
import styles from './match-arena.module.css'
import { MATCH_LOCK_MS } from '@/lib/match-presentation'

export type RoundState = 'idle' | 'locked' | 'correct' | 'wrong' | 'timeout'

/** Decorative lighting behind the readable desk. CSS-only, bounded particle
 * count, no canvas or WebGL allocation. Remount only when the verdict changes. */
export function RoundSpectacle({state,embedded=false}:{state:RoundState;embedded?:boolean}) {
  if(state==='idle')return null
  return <div key={state} className={styles.roundSpectacle} data-state={state} data-embedded={embedded} aria-hidden="true" style={{'--lock-duration':MATCH_LOCK_MS+'ms'} as CSSProperties}>
    <div className={styles.stageWash}/>
    <div className={styles.stageBeams}><i/><i/></div>
    <div className={styles.stageCorners}><i/><i/><i/><i/></div>
    <div className={styles.pulseOrigin}><i/><i/><i/></div>
    {state==='correct'&&<div className={styles.verdictSparks}>
      {Array.from({length:18},(_,i)=>{
        const angle=(i*137.508-90)*Math.PI/180
        return <i key={i} style={{'--dx':Math.cos(angle)*(85+(i%3)*24)+'px','--dy':Math.sin(angle)*(75+(i%4)*19)+'px','--delay':(i%6)*24+'ms','--spark-angle':(i*41)+'deg','--spark-size':(i%3+2)+'px'} as CSSProperties}/>
      })}
    </div>}
  </div>
}

export function LockMeter() {
  return <span className={styles.lockMeter} style={{'--lock-duration':MATCH_LOCK_MS+'ms'} as CSSProperties} aria-hidden="true"><i/></span>
}
