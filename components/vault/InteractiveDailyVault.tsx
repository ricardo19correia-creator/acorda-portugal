'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import { ChevronRight, Gift } from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { hasVaultSession } from './VaultSessionOnly'
import {
  claimDailyVault,
  fetchVaultStatus,
  type VaultStatusResponse,
  type VaultRewardInfo,
  type VaultClaimResponse,
} from '@/lib/vault-service'
import {
  playVaultButtonClick,
  playVaultMechanismHum,
  playVaultLockClick,
  playVaultLightBurst,
  playVaultRewardFanfare,
  playVaultExitHum,
  triggerVaultHaptic,
} from '@/lib/sound-engine'
import { cn } from '@/lib/utils'
import { VaultArtwork } from './VaultArtwork'
import { VaultCinema } from './VaultCinema'
import styles from './VaultCinema.module.css'

export type VaultAnimStage =
  | 'IDLE'
  | 'CINEMA_FOCUS'
  | 'RUMBLE'
  | 'LOCK_SEQUENCE'
  | 'DOOR_OPENING'
  | 'JACKPOT_REVEAL'
  | 'DISSOLVE_EXIT'

interface InteractiveDailyVaultProps {
  onOpenAuth?: () => void
  isAuthenticated?: boolean
  onRewardClaimed?: (reward: VaultRewardInfo, streak: number) => void
  variant?: 'home' | 'page'
  onOpeningChange?: (opening: boolean) => void
}

export function InteractiveDailyVault(props: InteractiveDailyVaultProps) {
  const auth = useAuth()

  // Never mount the vault, request its status or retain its animations for visitors.
  // Key the experience by UID so changing accounts cannot reuse another user's status.
  if (!hasVaultSession(auth) || !auth.user || props.isAuthenticated === false) return null

  return <AuthenticatedDailyVault key={auth.user.uid} {...props} />
}

function AuthenticatedDailyVault({
  onRewardClaimed,
  onOpeningChange,
  variant = 'home',
}: InteractiveDailyVaultProps) {
  const { user, profile } = useAuth()
  const [status, setStatus] = useState<VaultStatusResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [animStage, setAnimStage] = useState<VaultAnimStage>('IDLE')
  const [isOpening, setIsOpening] = useState(false)
  const [claimedReward, setClaimedReward] = useState<VaultRewardInfo | null>(null)
  const [currentStreak, setCurrentStreak] = useState(0)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [activeLock, setActiveLock] = useState<number>(0)
  const [claimedUntil, setClaimedUntil] = useState(0)
  const openingRef = useRef(false)
  const animationRef = useRef<AbortController | null>(null)
  const resultRef = useRef<VaultClaimResponse | null>(null)

  useEffect(() => () => animationRef.current?.abort(), [])

  // 1. Deteção de Acessibilidade / Reduced Motion
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const media = window.matchMedia('(prefers-reduced-motion: reduce)')
      const stored = localStorage.getItem('ap_reduced_motion') === 'true'
      setReducedMotion(media.matches || stored)
    }
  }, [])

  // 2. Carregar Status Autoritativo do Servidor / Firestore (SSOT)
  const loadStatus = useCallback(async () => {
    if (!user || user.isAnonymous) return

    setIsLoading(true)
    const data = await fetchVaultStatus()
    setIsLoading(false)

    if (data && data.success) {
      setStatus(data)
      setCurrentStreak(data.currentStreak || 0)
    } else {
      // Se a chamada de rede falhar temporariamente, manter estado anterior ou não permitir flash
      setStatus((prev) => prev || null)
    }
  }, [user])

  useEffect(() => {
    loadStatus()

    const handleVaultUpdated = () => loadStatus()
    window.addEventListener('vault_updated', handleVaultUpdated)
    window.addEventListener('focus', loadStatus)

    return () => {
      window.removeEventListener('vault_updated', handleVaultUpdated)
      window.removeEventListener('focus', loadStatus)
    }
  }, [loadStatus])

  // 3. Temporizador Inteligente: Quando as 24h exatas expirarem, o cofre reaparece automaticamente
  useEffect(() => {
    if (!status || status.canClaim || !status.nextAvailableAt) return

    const now = Date.now()
    const msUntilAvailable = Math.max(1000, status.nextAvailableAt - now + 500)

    // Se estiver a menos de 24 horas, definir timeout reativo
    if (msUntilAvailable <= 24 * 60 * 60 * 1000) {
      const timer = setTimeout(() => {
        loadStatus()
      }, msUntilAvailable)
      return () => clearTimeout(timer)
    }
  }, [status, loadStatus])

  // The backend remains the sole source of rewards. Animation waits for a successful
  // transaction and never starts a second request or invents a local reward.
  const handleTriggerOpen = async () => {
    if (openingRef.current || animStage !== 'IDLE' || isLoading || !user || user.isAnonymous || !status?.canClaim) return
    openingRef.current = true
    const controller = new AbortController()
    animationRef.current = controller
    const signal = controller.signal
    const pause = (ms: number) => cancellableDelay(reducedMotion ? Math.min(ms, 150) : ms, signal)
    setIsOpening(true)
    onOpeningChange?.(true)
    setActiveLock(0)
    setClaimedReward(null)
    setAnimStage('CINEMA_FOCUS')
    playVaultButtonClick()
    triggerVaultHaptic('click')

    const claimPromise = claimDailyVault().catch(() => null)
    if (!await pause(560)) return
    setAnimStage('RUMBLE')
    playVaultMechanismHum()
    triggerVaultHaptic('burst')

    const [claimResult, completed] = await Promise.all([claimPromise, pause(520)])
    if (signal.aborted || !completed) return
    if (!claimResult?.success || !claimResult.reward) {
      openingRef.current = false
      setIsOpening(false)
      setAnimStage('IDLE')
      onOpeningChange?.(false)
      if (claimResult?.cooldownRemainingMs && claimResult.cooldownRemainingMs > 0) {
        setClaimedUntil(claimResult.nextAvailableAt || Date.now() + claimResult.cooldownRemainingMs)
        setStatus(prev => prev ? { ...prev, canClaim: false } : null)
      }
      loadStatus()
      return
    }

    resultRef.current = claimResult
    setClaimedReward(claimResult.reward)
    setCurrentStreak(claimResult.streak)
    setAnimStage('LOCK_SEQUENCE')
    for (let lock = 1; lock <= 3; lock++) {
      if (signal.aborted) return
      setActiveLock(lock)
      playVaultLockClick(lock)
      triggerVaultHaptic('lock')
      if (!await pause(lock === 3 ? 580 : 470)) return
    }

    // Complete the cinematic opening of the matching rendered safe before revealing the actual prize.
    setAnimStage('DOOR_OPENING')
    playVaultLightBurst()
    triggerVaultHaptic('burst')
    if (!await pause(1500)) return
    setAnimStage('JACKPOT_REVEAL')
    playVaultRewardFanfare(claimResult.reward.type, claimResult.isDay7Special)
    triggerVaultHaptic('success')
    onRewardClaimed?.(claimResult.reward, claimResult.streak)
  }

  const handleCollectReward = async () => {
    if (animStage !== 'JACKPOT_REVEAL') return
    const signal = animationRef.current?.signal
    if (!signal || signal.aborted) return
    setAnimStage('DISSOLVE_EXIT')
    playVaultExitHum()
    triggerVaultHaptic('click')
    if (!await cancellableDelay(reducedMotion ? 100 : 560, signal)) return
    const result = resultRef.current
    if (result) {
      setClaimedUntil(result.nextAvailableAt)
      setStatus(prev => prev ? { ...prev, canClaim: false, cooldownRemainingMs: result.cooldownRemainingMs, nextAvailableAt: result.nextAvailableAt, lastOpenedAt: result.openedAt } : null)
    }
    openingRef.current = false
    setIsOpening(false)
    setAnimStage('IDLE')
    onOpeningChange?.(false)
    loadStatus()
  }

  // ==========================================================================
  // REGRA FUNDAMENTAL E DEFINITIVA DO COFRE:
  // Se o utilizador já abriu o cofre nas últimas 24h reais:
  // → NÃO mostrar Cofre;
  // → NÃO mostrar Cofre bloqueado;
  // → NÃO mostrar contador nem tempo restante;
  // → NÃO mostrar mensagens de cooldown;
  // → NÃO mostrar placeholder nem deixar espaço vazio.
  // SILÊNCIO VISUAL ABSOLUTO: O componente retorna rigorosamente null.
  // ==========================================================================
  const lastOpened = profile?.lastVaultOpenedAt || status?.lastOpenedAt
  const isProfileInCooldown =
    typeof lastOpened === 'number' && Date.now() - lastOpened < 24 * 60 * 60 * 1000

  // Se já fez claim agora, ou o perfil diz cooldown, ou o servidor diz canClaim = false:
  const isCurrentlyAvailable =
    Date.now() >= claimedUntil &&
    !isProfileInCooldown &&
    Boolean(status?.canClaim)

  if (!isCurrentlyAvailable && animStage === 'IDLE') {
    return null
  }

  if (animStage !== 'IDLE') {
    return <VaultCinema stage={animStage} locks={activeLock} reward={claimedReward} streak={currentStreak} reducedMotion={reducedMotion} special={Boolean(resultRef.current?.isDay7Special)} onCollect={handleCollectReward} />
  }

  if (variant === 'home') return (
    <button
      type="button"
      onClick={handleTriggerOpen}
      disabled={isLoading || isOpening}
      className={cn(styles.arenaVault, reducedMotion && styles.reduced)}
      aria-label="Cofre diário disponível — abrir recompensa"
      title="Cofre diário — abrir recompensa"
      data-vault-entry="tesouro-v6"
    >
      <span className={styles.arenaVaultWell} aria-hidden="true">
        <span className={styles.arenaVaultLight}/>
        <VaultArtwork compact className={styles.arenaVaultArt}/>
      </span>
      <span className={styles.arenaVaultCopy}>
        <span className={styles.arenaVaultName}>COFRE</span>
        <span className={styles.arenaVaultHint}><span className={styles.availableDot}/> Abrir</span>
      </span>
    </button>
  )

  return (
    <button
      type="button"
      onClick={handleTriggerOpen}
      disabled={isLoading || isOpening}
      className={cn(styles.idle, styles.idlePage, reducedMotion && styles.reduced)}
      aria-label="Cofre Diário disponível — tocar para abrir"
      title="Cofre Diário — tocar para abrir"
      data-vault-entry="tesouro-v6"
    >
      <span className={styles.idleHalo} aria-hidden="true"/>
      <span className={styles.idleWell}><VaultArtwork compact className={styles.idleArt}/></span>
      <span className={styles.idleCopy}><span className={styles.idleTag}><span className={styles.availableDot}/> DISPONÍVEL</span><strong>TESOURO NACIONAL</strong><small><Gift size={13}/> Abrir cofre diário</small></span>
      <ChevronRight className={styles.idleArrow} aria-hidden="true"/>
    </button>
  )
}

/** An aborted/unmounted cinematic cannot play late audio or update an old account. */
function cancellableDelay(ms: number, signal: AbortSignal): Promise<boolean> {
  return new Promise(resolve => {
    if (signal.aborted) { resolve(false); return }
    const finish = (completed: boolean) => {
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      resolve(completed)
    }
    const cancel = () => finish(false)
    const timer = setTimeout(() => finish(true), ms)
    signal.addEventListener('abort', cancel, { once: true })
  })
}
