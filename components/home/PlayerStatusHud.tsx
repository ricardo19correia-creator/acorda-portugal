'use client'

import Link from 'next/link'
import { ChevronRight, Flame, LogIn, MapPin } from 'lucide-react'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { calculateLevelProgress } from '@/lib/progression'
import type { UserProfile } from '@/lib/game-data'
import { DEFAULT_AVATAR } from '@/lib/avatars'
import styles from './Lobby.module.css'

interface PlayerStatusHudProps {
  user: any
  profile: UserProfile | null
  onOpenAuth?: () => void
}

export function PlayerStatusHud({ user, profile, onOpenAuth }: PlayerStatusHudProps) {
  if (user && !profile) {
    return (
      <section aria-label="A carregar estado do jogador" className={`${styles.hud} animate-pulse`}>
        <span className="w-10 h-10 rounded-full bg-white/10 shrink-0" />
        <span className="flex-1 space-y-2"><span className="block h-3 w-24 rounded bg-white/10"/><span className="block h-2 rounded bg-white/10"/></span>
      </section>
    )
  }
  if (user && profile) {
    const xp = Number.isFinite(profile.xp) ? Math.max(0, profile.xp) : 0
    const level = calculateLevelProgress(xp)
    const name = profile.displayName || user.displayName || 'Jogador'
    const district = (profile.district || 'Portugal').trim()
    const streak = Number.isFinite(profile.streak) ? profile.streak : 0
    const formatter = new Intl.NumberFormat('pt-PT')
    const pct = Math.round(level.progressPercentage)
    return (
      <section aria-label="Estado do jogador" className={styles.hud}>
        <div className="shrink-0"><UserAvatar profile={profile} src={profile.photoURL || DEFAULT_AVATAR.image} size="sm" isCurrentUser /></div>
        <div className={styles.hudInfo}>
          <div className={styles.hudTop}>
            <span className={styles.playerName}>{name}</span>
            <span className={styles.playerDistrict}><MapPin size={11} />{district}</span>
          </div>
          <div className={styles.xpLine}><span>NÍVEL {level.currentLevel.level}</span><span>{formatter.format(xp)} XP {streak > 0 && <span className="inline-flex items-center gap-0.5 text-orange-300 ml-1"><Flame size={10} />{streak}d</span>}</span></div>
          <div role="progressbar" aria-label="Progresso para o próximo nível" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className={styles.progress}><span style={{ width: `${pct}%` }} /></div>
        </div>
        <Link href="/perfil" aria-label="Ver perfil" className={styles.profileLink}><ChevronRight size={19} aria-hidden="true" /></Link>
      </section>
    )
  }
  return (
    <section aria-label="Aviso de entrada" className={styles.hud}>
      <div className={styles.guestIcon}><LogIn size={20} aria-hidden="true" /></div>
      <div className={styles.hudInfo}><span className={styles.playerName}>Bem-vindo ao Desafio Nacional</span><span className={styles.guestText}>Experimenta primeiro. Cria conta quando quiseres guardar progresso.</span></div>
      <Link href="/entrar" onClick={e => { if (onOpenAuth) { e.preventDefault(); onOpenAuth() } }} className={styles.loginLink}>ENTRAR</Link>
    </section>
  )
}
