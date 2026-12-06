'use client'

import { AidArtwork } from '@/components/aid-artwork'
import React from 'react'
import { Check, Loader2, PhoneCall } from 'lucide-react'
import styles from './match-arena.module.css'

export interface QuizPowerUpsBarProps {
  stockLuna?: number
  lunaUsed?: boolean
  onUseLuna?: () => void
  stock5050?: number
  stockFreeze?: number
  stockPublicVote?: number
  inventory?: Record<string, any>
  disabled?: boolean
  isProcessing?: boolean
  used5050: boolean
  usedPublicVote?: boolean
  isFrozen?: boolean
  freezeTimeLeft?: number
  onUse5050: () => void
  onUseFreeze?: () => void
  onUsePublicVote?: () => void
  onRequestPreview?: (aidType: '5050' | 'publicVote' | 'freeze') => void
}

/**
 * 🇵🇹 ACORDA PORTUGAL — BARRA DE ARTEFACTOS DE PODER (LIFELINES)
 * Apresentação dos poderes do jogo como artefactos sagrados de competição:
 * - 50:50 (Cisão Dourada)
 * - Congelar Tempo (Cristal Glacial +15s)
 * - Ajuda do Público (Voz da Nação)
 */
export function QuizPowerUpsBar({
  stockLuna = 0, lunaUsed = false, onUseLuna,
  stock5050,
  stockFreeze,
  stockPublicVote,
  inventory = {},
  disabled = false,
  isProcessing = false,
  used5050,
  usedPublicVote = false,
  isFrozen = false,
  freezeTimeLeft = 0,
  onUse5050,
  onUseFreeze,
  onUsePublicVote,
  onRequestPreview,
}: QuizPowerUpsBarProps) {
  // 1. Stock do 50:50
  const count5050 = Math.max(
    0,
    typeof stock5050 === 'number'
      ? stock5050
      : Number(
          inventory['powerUps']?.fiftyFifty ??
            inventory['AID_002'] ??
            inventory['aid_50_50'] ??
            inventory['consumable_50_50'] ??
            inventory['help5050'] ??
            inventory['utilities']?.fiftyFifty ??
            0,
        ),
  )

  // 2. Stock de Congelar Tempo
  const countFreeze = Math.max(
    0,
    typeof stockFreeze === 'number'
      ? stockFreeze
      : Number(
          inventory['powerUps']?.freeze ??
            inventory['powerUps']?.freezeTime ??
            inventory['powerUps']?.congelar ??
            inventory['AID_004'] ??
            inventory['aid_freeze_time'] ??
            inventory['consumable_congelar_tempo'] ??
            inventory['freezeTime'] ??
            inventory['utilities']?.freezeTime ??
            0,
        ),
  )

  // 3. Stock de Ajuda do Público
  const countPublicVote = Math.max(
    0,
    typeof stockPublicVote === 'number'
      ? stockPublicVote
      : Number(
          inventory['powerUps']?.publicVote ??
            inventory['powerUps']?.publico ??
            inventory['AID_003'] ??
            inventory['aid_public_vote'] ??
            inventory['consumable_public_vote'] ??
            inventory['HELP_005'] ??
            inventory['publicVote'] ??
            inventory['utilities']?.publicVote ??
            0,
        ),
  )

  const isGloballyDisabled = disabled || isProcessing

  // Bloqueio rigoroso: desativa se a quantidade for 0 ou já usado nesta pergunta
  const canUse5050 = !isGloballyDisabled && !used5050 && count5050 > 0
  const canUseFreeze =
    !isGloballyDisabled &&
    !isFrozen &&
    countFreeze > 0 &&
    typeof onUseFreeze === 'function'

  const canUsePublicVote =
    !isGloballyDisabled &&
    !usedPublicVote &&
    countPublicVote > 0 &&
    (typeof onUsePublicVote === 'function' || typeof onRequestPreview === 'function')

  const handleClick5050 = () => {
    if (!canUse5050) return
    if (onRequestPreview && count5050 > 0) {
      onRequestPreview('5050')
    } else {
      onUse5050()
    }
  }

  const handleClickFreeze = () => {
    if (!canUseFreeze) return
    if (onRequestPreview && countFreeze > 0) {
      onRequestPreview('freeze')
    } else if (onUseFreeze) {
      onUseFreeze()
    }
  }

  const handleClickPublicVote = () => {
    if (!canUsePublicVote) return
    if (onRequestPreview && countPublicVote > 0) {
      onRequestPreview('publicVote')
    } else if (onUsePublicVote) {
      onUsePublicVote()
    }
  }

  const aids = [
    { kind: '5050', label: '50/50', count: count5050, enabled: canUse5050, active: used5050, used: used5050, action: handleClick5050, icon: <AidArtwork aidId="AID_002" /> },
    { kind: 'publicVote', label: 'Ajuda do Público', count: countPublicVote, enabled: canUsePublicVote, active: usedPublicVote, used: usedPublicVote, action: handleClickPublicVote, icon: <AidArtwork aidId="AID_003" /> },
    { kind: 'freeze', label: 'Congelar Tempo', count: countFreeze, enabled: canUseFreeze, active: isFrozen, used: false, action: handleClickFreeze, icon: <AidArtwork aidId="AID_004" /> },
    ...(onUseLuna ? [{kind:'luna',label:'Ligar',count:stockLuna,enabled:!isGloballyDisabled&&!isFrozen&&!lunaUsed,active:lunaUsed,used:lunaUsed,action:onUseLuna,icon:<PhoneCall/>}] : []),
  ]

  return (
    <div className={styles.aids} data-luna={Boolean(onUseLuna)} aria-label="Ajudas disponíveis">
      {aids.map(aid => (
        <button key={aid.kind} type="button" className={styles.aid}
          data-kind={aid.kind} data-active={aid.active}
          disabled={!aid.enabled} onClick={aid.action}
          aria-label={`${aid.label} (${aid.count} disponíveis)`}
        >
          <span className={styles.aidIcon} aria-hidden="true">
            {aid.icon}
            {(isProcessing || aid.used) && <span className={styles.aidStateBadge}>
              {isProcessing ? <Loader2 className="animate-spin" /> : <Check />}
            </span>}
          </span>
          <span className={styles.aidInfo}>
            <b>{aid.label}</b>
            <small>{aid.used ? 'Usado' : aid.kind === 'freeze' && isFrozen ? `${freezeTimeLeft}s` : `×${aid.count}`}</small>
          </span>
        </button>
      ))}
    </div>
  )
}
