'use client'

import React from 'react'
import { Check, X, ChevronRight } from 'lucide-react'
import styles from './match-arena.module.css'
import { StudioFrame } from './studio-frame'

export type AnswerState = 'idle' | 'selected' | 'correct' | 'wrong' | 'muted'
export interface AnswerOptionProps {
  optionKey: 'A' | 'B' | 'C' | 'D'
  text: string
  state: AnswerState
  disabled?: boolean
  eliminated?: boolean
  isSelected?: boolean
  publicVotePercent?: number
  onSelect?: () => void
}

export function AnswerOption({
  optionKey, text, state, disabled = false, eliminated = false,
  isSelected = false, publicVotePercent, onSelect,
}: AnswerOptionProps) {
  const visualState = eliminated ? 'eliminated' : state === 'idle' && isSelected ? 'selected' : state
  const label = visualState === 'selected' ? 'Resposta bloqueada' : visualState === 'correct' ? 'Resposta correta' : visualState === 'wrong' ? 'Resposta errada' : eliminated ? 'Opção eliminada' : undefined
  return (
    <button
      type="button"
      disabled={disabled || eliminated || state === 'muted'}
      onClick={onSelect}
      aria-label={`Opção ${optionKey}: ${text}${label ? ` — ${label}` : ''}`}
      aria-pressed={isSelected}
      className={styles.answer}
      data-state={visualState}
    >
      <StudioFrame answer/>
      {(['selected','correct','wrong'].includes(visualState)) && <span className={styles.answerEnergy} aria-hidden="true"><i/><i/></span>}
      <span className={styles.answerLetter}>
        <span>{visualState === 'correct' ? <Check aria-hidden="true" /> : visualState === 'wrong' ? <X aria-hidden="true" /> : optionKey}</span>
      </span>
      <span className={styles.answerText}>{text}</span>
      {eliminated ? <span className={styles.vote}>50/50</span> : publicVotePercent !== undefined ? (
        <span className={styles.vote}>{publicVotePercent}%</span>
      ) : visualState === 'idle' ? <ChevronRight className={styles.answerArrow} aria-hidden="true" /> : null}
    </button>
  )
}
