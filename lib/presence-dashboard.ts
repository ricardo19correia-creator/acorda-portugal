import { VALID_DISTRICTS, type ValidDistrict } from '@/data/districts'
import type { RealPlayerPresence, RealUserActivity } from '@/lib/presence-core'

export type PresenceActivityFilter = 'all' | RealUserActivity
export type PresenceTerritory = ValidDistrict | 'unknown'
export type PresenceTerritoryFilter = 'all' | PresenceTerritory

export const presenceSearchText = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-PT').trim()
const territoryLabels = new Map(VALID_DISTRICTS.map(district => [presenceSearchText(district), district]))
const collator = new Intl.Collator('pt-PT', { sensitivity: 'base', numeric: true })

export function playerTerritory(player: Pick<RealPlayerPresence, 'district'>): PresenceTerritory {
  return territoryLabels.get(presenceSearchText(player.district || '')) ?? 'unknown'
}

export function territoryLabel(territory: PresenceTerritory): string {
  return territory === 'unknown' ? 'Sem distrito definido' : territory
}

/** Use the exact same verified, expiring player list that feeds the header. */
export function summarizePresence(players: readonly RealPlayerPresence[]) {
  const territoryCounts = Object.fromEntries([...VALID_DISTRICTS, 'unknown'].map(district => [district, 0])) as Record<PresenceTerritory, number>
  const activityCounts: Record<PresenceActivityFilter, number> = { all: players.length, browsing: 0, playing: 0, duel: 0 }
  for (const player of players) {
    territoryCounts[playerTerritory(player)]++
    activityCounts[player.activity]++
  }
  const territories = VALID_DISTRICTS.map(district => ({ district, count: territoryCounts[district] }))
    .sort((a, b) => b.count - a.count || collator.compare(a.district, b.district))
  return { activityCounts, territoryCounts, territories, activeTerritories: territories.filter(territory => territory.count > 0).length }
}

export function filterPresencePlayers(players: readonly RealPlayerPresence[], filters: {
  query: string; activity: PresenceActivityFilter; territory: PresenceTerritoryFilter; currentUid?: string
}): RealPlayerPresence[] {
  const query = presenceSearchText(filters.query)
  return players.filter(player => {
    const district = playerTerritory(player)
    return (filters.activity === 'all' || player.activity === filters.activity)
      && (filters.territory === 'all' || district === filters.territory)
      && (!query || presenceSearchText(player.displayName + ' ' + territoryLabel(district)).includes(query))
  }).sort((a, b) => {
    // Don't reorder the roster on every heartbeat or polling cycle.
    if (a.userId === filters.currentUid && b.userId !== filters.currentUid) return -1
    if (b.userId === filters.currentUid && a.userId !== filters.currentUid) return 1
    return collator.compare(a.displayName, b.displayName) || a.userId.localeCompare(b.userId)
  })
}
