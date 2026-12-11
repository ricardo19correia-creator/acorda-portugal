import type { RankingPlayer } from '@/lib/rankings'

export type ArenaMode = 'nacional' | 'distrito' | 'duelos'
export const normalize = (value: string | undefined) => (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
export const amount = (value: number) => new Intl.NumberFormat('pt-PT').format(Math.max(0, Number.isFinite(value) ? value : 0))
export function rankPlayers(players: RankingPlayer[], mode: ArenaMode, district = ''): RankingPlayer[] {
  return players.filter(p => (mode !== 'distrito' || normalize(p.district) === normalize(district)) && (mode !== 'duelos' || (p.duelsPlayed ?? (p.wins1v1 + p.losses1v1 + (p.draws1v1 ?? 0))) > 0))
    .sort((a,b) => (
      mode === 'duelos'
        ? b.wins1v1 - a.wins1v1 || b.rating - a.rating || b.accuracyRate - a.accuracyRate
        : b.xp - a.xp || b.accuracyRate - a.accuracyRate || b.wins1v1 - a.wins1v1
    ) || a.uid.localeCompare(b.uid))
    .map((p,i) => ({...p, pos:i+1}))
}
export function searchPlayers(players: RankingPlayer[], term: string) {
  const q = normalize(term)
  return q ? players.filter(p => [p.displayName,p.district,p.title,p.city].some(s => normalize(s).includes(q))) : players
}
export function score(p: RankingPlayer, mode: ArenaMode) { return mode === 'duelos' ? p.wins1v1 : p.xp }
