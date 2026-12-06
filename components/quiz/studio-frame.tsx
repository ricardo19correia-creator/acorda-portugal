import React from 'react'
import styles from './match-arena.module.css'

/** Original faceted broadcast set, with a transparent centre so the owned arena
 * stays visible. Non-scaling strokes retain fine detail on mobile and desktop. */
export function StudioFrame({answer=false}: {answer?:boolean}) {
  return <svg className={answer ? styles.answerFrame : styles.questionFrame} viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path className={styles.frameOuter} vectorEffect="non-scaling-stroke" d="M52 3 H948 Q959 3 966 18 L997 88 Q1001 100 997 112 L966 182 Q959 197 948 197 H52 Q41 197 34 182 L3 112 Q-1 100 3 88 L34 18 Q41 3 52 3Z"/>
    <path className={styles.frameInner} vectorEffect="non-scaling-stroke" d="M56 12 H944 Q953 12 960 28 L988 90 Q992 100 988 110 L960 172 Q953 188 944 188 H56 Q47 188 40 172 L12 110 Q8 100 12 90 L40 28 Q47 12 56 12Z"/>
    <path className={styles.frameAccent} vectorEffect="non-scaling-stroke" d="M68 3 H230 M770 197 H932"/>
    {answer && <path className={styles.frameSignal} vectorEffect="non-scaling-stroke" pathLength="100" d="M52 3 H948 Q959 3 966 18 L997 88 Q1001 100 997 112 L966 182 Q959 197 948 197 H52 Q41 197 34 182 L3 112 Q-1 100 3 88 L34 18 Q41 3 52 3Z"/>}
  </svg>
}
