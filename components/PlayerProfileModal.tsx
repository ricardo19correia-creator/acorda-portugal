'use client'

import { LivingTitle } from '@/components/ui/LivingTitle'


import { formatPosition } from '@/lib/format-position'
import React from 'react'
import Link from 'next/link'
import {
  Trophy,
  Swords,
  Flame,
  Shield,
  MapPin,
  Crown,
  Play,
  X,
  TrendingUp,
  Percent,
  Sparkles,
} from 'lucide-react'
import { UserAvatar } from '@/components/ui/UserAvatar'
import {
  calculateCompetitiveDivision,
  DIVISION_COLORS,
  type CompetitiveDivision,
} from '@/lib/rankings'
import { cn } from '@/lib/utils'

export interface PlayerProfileData {
  id: string
  username: string
  avatarUrl?: string
  equippedFrame?: string
  level: number
  xp: number
  title?: string
  district?: string
  virtualMoney?: number
  rankPosition?: number
  districtRankPosition?: number
  isVip?: boolean
  rating?: number
  division?: CompetitiveDivision
  stats?: {
    duelsWon: number
    duelsLost?: number
    duelsDrawn?: number
    duelsTotal: number
    accuracyRate: number
    streak?: number
  }
  badges?: { icon: string; name: string }[]
}

interface PlayerProfileModalProps {
  player: PlayerProfileData | null
  isOpen: boolean
  onClose: () => void
  onChallenge?: (playerUid: string) => void
}

export default function PlayerProfileModal({
  player,
  isOpen,
  onClose,
  onChallenge,
}: PlayerProfileModalProps) {
  if (!isOpen || !player) return null

  const wins = player.stats?.duelsWon ?? 0
  const losses = player.stats?.duelsLost ?? 0
  const draws = player.stats?.duelsDrawn ?? 0
  const totalGames = Math.max(player.stats?.duelsTotal ?? 0, wins + losses + draws)
  const rating = totalGames > 0 && typeof player.rating === 'number' && Number.isFinite(player.rating) ? player.rating : 1000
  const division = calculateCompetitiveDivision(rating, totalGames)
  const divStyle = DIVISION_COLORS[division]
  const winRate = totalGames > 0 ? Math.round((wins / totalGames) * 100) : 0
  const accuracy = typeof player.stats?.accuracyRate === 'number' ? player.stats.accuracyRate : 0

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-slate-950 border border-cyan-500/30 rounded-3xl sm:rounded-4xl p-5 sm:p-7 landscape:p-4 shadow-2xl text-slate-100">
        {/* Glow Superior Temático */}
        <div className="absolute top-0 inset-x-0 h-32 bg-gradient-to-b from-cyan-500/15 via-emerald-500/10 to-transparent pointer-events-none" />

        {/* Botão Fechar */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white text-sm font-bold w-8 h-8 flex items-center justify-center rounded-full bg-slate-900 border border-slate-800 transition-colors z-10 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Cabeçalho do Perfil */}
        <div className="relative flex flex-col items-center text-center mt-2 mb-5">
          <div className="relative mb-3">
            <UserAvatar
              playerId={player.id}
              src={player.avatarUrl}
              name={player.username}
              activeFrame={player.equippedFrame}
              equippedFrame={player.equippedFrame}
              size="xl"
              rank={player.rankPosition}
              borderGlowColor={player.isVip ? '#fbbf24' : '#06b6d4'}
            />
            {player.rankPosition && (
              <span className="absolute -bottom-2 -right-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 border-2 border-slate-950 shadow-md">
                {formatPosition(player.rankPosition)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-xl sm:text-2xl font-black text-white font-display">
              {player.username}
            </h3>
            {player.isVip && (
              <span className="text-[10px] px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold uppercase tracking-wider">
                👑 VIP
              </span>
            )}
          </div>

          <div className="mb-1.5"><LivingTitle title={player.title || 'Noviço da Nação'} /></div>

          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-amber-400" />
              {player.district || 'Portugal'}
            </span>
            <span>•</span>
            <span className="font-bold text-slate-300">Nível {player.level || 1}</span>
            <span>•</span>
            <span className="font-mono text-cyan-400 font-bold">
              {player.xp.toLocaleString('pt-PT')} XP
            </span>
          </div>
        </div>

        {/* Divisão Competitiva de Duelos */}
        <div
          className={cn(
            'my-3 p-3.5 rounded-2xl border flex items-center justify-between shadow-lg',
            divStyle.bg,
            divStyle.border,
            divStyle.glow
          )}
        >
          <div className="flex items-center gap-2.5">
            <Swords className={cn('w-5 h-5', divStyle.text)} />
            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 block">
                DIVISÃO COMPETITIVA 1V1
              </span>
              <span className={cn('font-black text-sm font-display uppercase', divStyle.text)}>
                {division}
              </span>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[10px] font-mono font-bold uppercase text-slate-400 block">
              Rating Elo
            </span>
            <span className="font-black text-base font-mono text-white">
              {rating}{totalGames === 0 && <small className="block text-[9px] text-slate-400">Inicial</small>}
            </span>
          </div>
        </div>

        {totalGames === 0 && <p className="text-center text-xs text-slate-400">A divisão é atribuída após o primeiro duelo oficial válido.</p>}
        {/* Grid de Estatísticas 1v1 Oficiais */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 my-3 text-center">
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-2.5">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">
              Vitórias 1v1
            </span>
            <span className="text-base font-black text-emerald-400 font-mono">
              {wins}
            </span>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-2.5">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">
              Derrotas 1v1
            </span>
            <span className="text-base font-black text-rose-400 font-mono">
              {losses}
            </span>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-2.5">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Empates</span>
            <span className="text-base font-black text-amber-300 font-mono">{draws}</span>
          </div>
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-2.5">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">
              Taxa Vitórias
            </span>
            <span className="text-base font-black text-cyan-400 font-mono">
              {totalGames > 0 ? `${winRate}%` : '—'}
            </span>
          </div>
        </div>

        {/* Resumo de Eficácia e Duelos Oficiais */}
        <div className="my-3.5 p-3 rounded-2xl bg-white/[0.02] border border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 block">
                Total de Duelos
              </span>
              <span className="text-xs font-bold text-slate-200">
                {totalGames} disputados
              </span>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 block">
              Precisão Geral
            </span>
            <span className="text-sm font-black font-mono text-amber-400">
              {accuracy > 0 ? `${accuracy}%` : '—'}
            </span>
          </div>
        </div>

        {/* Botão de Ação: Desafiar para Duelo */}
        <div className="pt-2 border-t border-white/10 flex gap-2">
          <Link
            href={`/jogar/duelo?opponent=${encodeURIComponent(player.id)}`}
            className="flex-1 button-game-primary rounded-2xl py-3 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shadow-lg hover:scale-102 transition-transform"
          >
            <Swords className="w-4 h-4" />
            <span>Desafiar para Duelo 1v1</span>
          </Link>
        </div>
      </div>
    </div>
  )
}
