'use client'
import type { AvailableVirtualOpponent } from '@/hooks/use-virtual-opponents'
export function VirtualProfileDetails({player}:{player:AvailableVirtualOpponent}){
  return <details className="text-xs text-slate-300">
    <summary className="cursor-pointer font-semibold text-emerald-300">Ver perfil</summary>
    <div className="mt-2 space-y-1">
      <p>Adversário virtual · modo livre</p>
      <p>{player.xp.toLocaleString('pt-PT')} XP virtual · {player.matches} duelos iniciados</p>
      <p>{player.correct}/{player.answers} respostas certas{player.answers>0?' · '+Math.round(player.correct/player.answers*100)+'%':''}</p>
    </div>
  </details>
}
