import { isSyntheticPlayer } from '@/lib/synthetic-player'
import { collection, query, limit, getDocs, onSnapshot } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { calculateLevelProgress } from '@/lib/progression'
import { resolveProfileAvatar } from '@/lib/avatars'
import { resolvePlayerEquippedTitle } from '@/lib/titles'
import { extractUserXp } from '@/lib/economy-helpers'
import { leagueFor } from '@/lib/competition-core'

export type CompetitiveDivision =
  | 'Bronze'
  | 'Prata'
  | 'Ouro'
  | 'Platina'
  | 'Diamante'
  | 'Mestre'
  | 'Lendário'
  | 'Elite Portuguesa'
  | 'Mestre Nacional'
  | 'Lenda de Portugal'
  | 'Sem classificação'

export interface RankingPlayer {
  uid: string
  displayName: string
  photoURL?: string
  district: string
  city?: string
  region?: string
  xp: number
  level: number
  title: string
  equippedTitle?: string
  equippedFrame?: string
  isFounder?: boolean
  wins1v1: number
  losses1v1: number
  draws1v1?: number
  duelsPlayed?: number
  gamesPlayed: number
  accuracyRate: number
  rating: number
  division: CompetitiveDivision
  streak: number
  weeklyMovement: number
  isNewWeekly?: boolean
  pos?: number
  playerType?: 'human'
  isNpc?: false
  virtualMoney?: number
}

export interface DistrictAggregateStat {
  name: string
  pos: number
  players: number
  xp: number
  humanPlayers: number
  botPlayers: number
  humanXp: number
  botXp: number
}

export const ALL_DISTRICTS_LIST = [
  'Aveiro',
  'Beja',
  'Braga',
  'Bragança',
  'Castelo Branco',
  'Coimbra',
  'Évora',
  'Faro',
  'Guarda',
  'Leiria',
  'Lisboa',
  'Portalegre',
  'Porto',
  'Santarém',
  'Setúbal',
  'Viana do Castelo',
  'Vila Real',
  'Viseu',
  'Açores',
  'Madeira',
]

/**
 * Calcula a Divisão Competitiva a partir do Rating Elo
 */
export function calculateCompetitiveDivision(rating: number, games?: number): CompetitiveDivision {
  return games === 0 ? 'Sem classificação' : leagueFor(rating).name
}

const competitiveCount = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0

/** Only official ranked matches contribute to competitive statistics. */
export function officialCompetitiveStats(data: any) {
  const wins1v1 = competitiveCount(data?.wins)
  const losses1v1 = competitiveCount(data?.losses)
  const draws1v1 = competitiveCount(data?.draws)
  const duelsPlayed = Math.max(competitiveCount(data?.games), wins1v1 + losses1v1 + draws1v1)
  const rating = duelsPlayed > 0 && typeof data?.rating === 'number' && Number.isFinite(data.rating) ? Math.max(0, Math.min(3000, Math.round(data.rating))) : 1000
  return { wins1v1, losses1v1, draws1v1, duelsPlayed, rating, division: calculateCompetitiveDivision(rating, duelsPlayed) }
}

export const DIVISION_COLORS: Record<CompetitiveDivision, { bg: string; text: string; border: string; glow: string }> = {
  'Sem classificação': { bg: 'bg-slate-800/40', text: 'text-slate-300', border: 'border-slate-600', glow: 'shadow-none' },
  'Elite Portuguesa': { bg: 'bg-violet-500/20', text: 'text-violet-300', border: 'border-violet-400', glow: 'shadow-[0_0_15px_rgba(167,139,250,0.4)]' },
  'Mestre Nacional': { bg: 'bg-orange-500/20', text: 'text-orange-300', border: 'border-orange-400', glow: 'shadow-[0_0_15px_rgba(251,146,60,0.4)]' },
  'Lenda de Portugal': { bg: 'bg-amber-500/20', text: 'text-amber-300', border: 'border-amber-400', glow: 'shadow-[0_0_15px_rgba(245,158,11,0.5)]' },
  'Lendário': { bg: 'bg-amber-500/20', text: 'text-amber-300', border: 'border-amber-400', glow: 'shadow-[0_0_15px_rgba(245,158,11,0.5)]' },
  'Mestre': { bg: 'bg-purple-600/20', text: 'text-purple-300', border: 'border-purple-400', glow: 'shadow-[0_0_15px_rgba(168,85,247,0.5)]' },
  'Diamante': { bg: 'bg-cyan-500/20', text: 'text-cyan-300', border: 'border-cyan-400', glow: 'shadow-[0_0_15px_rgba(6,182,212,0.5)]' },
  'Platina': { bg: 'bg-emerald-500/20', text: 'text-emerald-300', border: 'border-emerald-400', glow: 'shadow-[0_0_15px_rgba(16,185,129,0.5)]' },
  'Ouro': { bg: 'bg-yellow-500/20', text: 'text-yellow-300', border: 'border-yellow-400', glow: 'shadow-[0_0_15px_rgba(234,179,8,0.5)]' },
  'Prata': { bg: 'bg-slate-300/20', text: 'text-slate-200', border: 'border-slate-300', glow: 'shadow-[0_0_15px_rgba(203,213,225,0.4)]' },
  'Bronze': { bg: 'bg-amber-800/20', text: 'text-amber-600', border: 'border-amber-700', glow: 'shadow-[0_0_15px_rgba(180,83,9,0.3)]' },
}

/**
 * Normaliza os dados de qualquer documento de jogador humano (publicProfiles) para RankingPlayer
 */
export function mapDocToRankingPlayer(id: string, data: any): RankingPlayer {
  const xp = extractUserXp(data, 0)
  const levelInfo = calculateLevelProgress(xp)
  const level = levelInfo.currentLevel.level
  const rawName = (data.displayName || data.name || data.username || data.email?.split('@')[0] || '').trim()
  const displayName = rawName || 'Jogador'
  const district = (data.district || data.region || '').trim()
  const city = typeof data.city === 'string' && data.city.trim() && data.city.trim().toLowerCase() !== 'portugal' ? data.city.trim() : undefined
  const photoURL = resolveProfileAvatar(data).image
  const resolvedTitle = resolvePlayerEquippedTitle(data, xp)
  const title = resolvedTitle.cleanName || levelInfo.currentLevel.cleanTitle || 'Jogador Nacional'
  const equippedFrame = data.equippedFrame || data.equipped?.frameId || data.frameId || undefined

  // Mirrored official fields only; never derive ELO from XP or legacy casual duels.
  const competitive = officialCompetitiveStats(typeof data.competitionRating === 'number' ? {
    rating: data.competitionRating, wins: data.wins1v1, losses: data.losses1v1, draws: data.draws1v1,
  } : null)
  const { wins1v1, losses1v1, draws1v1, duelsPlayed, rating, division } = competitive
  const gamesPlayed = typeof data.gamesPlayed === 'number' ? data.gamesPlayed : (data.stats?.totalGames || duelsPlayed)
  const accuracyRate = typeof data.accuracyRate === 'number' ? data.accuracyRate : (data.stats?.accuracyRate || 0)
  const streak = typeof data.streak === 'number' ? data.streak : 0

  // Movimento semanal determinístico (armazenado ou calculado a partir do histórico)
  const weeklyMovement = typeof data.weeklyMovement === 'number' ? data.weeklyMovement : (data.posVariation ?? 0)
  const isNewWeekly = Boolean(data.isNew || data.isNewWeekly)
  const virtualMoney = typeof data.virtualMoney === 'number' ? data.virtualMoney : typeof data.coins === 'number' ? data.coins : (typeof data.euros === 'number' ? data.euros : 0)

  return {
    uid: id,
    displayName,
    photoURL,
    district,
    city,
    region: district,
    xp,
    level,
    title,
    equippedTitle: title,
    equippedFrame,
    isFounder: Boolean(data.isFounder),
    wins1v1,
    losses1v1,
    draws1v1,
    duelsPlayed,
    gamesPlayed,
    accuracyRate,
    rating,
    division,
    streak,
    weeklyMovement,
    isNewWeekly,
    playerType: 'human',
    isNpc: false,
    virtualMoney,
  }
}

/**
 * Calcula a agregação distrital de XP e Jogadores Humanos Ativos
 */
export function computeDistrictStats(players: RankingPlayer[]): Map<string, DistrictAggregateStat> {
  const tempMap = new Map<string, {
    players: number
    xp: number
    humanPlayers: number
    botPlayers: number
    humanXp: number
    botXp: number
  }>()

  for (const d of ALL_DISTRICTS_LIST) {
    tempMap.set(d, {
      players: 0,
      xp: 0,
      humanPlayers: 0,
      botPlayers: 0,
      humanXp: 0,
      botXp: 0,
    })
  }

  players.forEach((p) => {
    const rawDist = (p.district || p.region || '').trim()
    const matched = ALL_DISTRICTS_LIST.find((d) => d.toLowerCase() === rawDist.toLowerCase())
    if (matched) {
      const cur = tempMap.get(matched)!
      const pXp = typeof p.xp === 'number' && !isNaN(p.xp) ? p.xp : 0
      tempMap.set(matched, {
        players: cur.players + 1,
        xp: cur.xp + pXp,
        humanPlayers: cur.humanPlayers + 1,
        botPlayers: 0,
        humanXp: cur.humanXp + pXp,
        botXp: 0,
      })
    }
  })

  const sortedList = Array.from(tempMap.entries()).map(([name, s]) => ({
    name,
    ...s,
  }))

  sortedList.sort((a, b) => {
    if (b.xp !== a.xp) return b.xp - a.xp
    if (b.players !== a.players) return b.players - a.players
    return a.name.localeCompare(b.name, 'pt-PT')
  })

  const finalMap = new Map<string, DistrictAggregateStat>()
  sortedList.forEach((item, index) => {
    finalMap.set(item.name, {
      ...item,
      pos: item.xp > 0 ? index + 1 : 0,
    })
  })

  return finalMap
}

/**
 * Obter Top Geral ou por Distrito exclusivamente com Jogadores Humanos Reais (publicProfiles)
 */
export async function fetchRankings(
  districtFilter: string = 'all',
  mode: 'xp' | 'duelos' | 'rating' = 'xp',
  queryLimit: number = 50
): Promise<RankingPlayer[]> {
  const humanList: RankingPlayer[] = []

  try {
    const pubRef = collection(db, 'publicProfiles')
    const pubSnap = await getDocs(query(pubRef, limit(200)))
    pubSnap.docs.forEach((d) => {
      if (!isSyntheticPlayer(d.id, d.data())) humanList.push(mapDocToRankingPlayer(d.id, d.data()))
    })
  } catch (error) {
    console.warn('[RANKINGS] Erro ao carregar publicProfiles do Firestore:', error)
  }

  let list = [...humanList]

  if (districtFilter !== 'all') {
    list = list.filter((p) => (p.district || p.region || '').toLowerCase() === districtFilter.toLowerCase())
  }

  list.sort((a, b) => {
    if (mode === 'duelos') {
      if ((b.wins1v1 || 0) !== (a.wins1v1 || 0)) return (b.wins1v1 || 0) - (a.wins1v1 || 0)
      return (b.rating || 0) - (a.rating || 0)
    }
    if (mode === 'rating') {
      if ((b.rating || 0) !== (a.rating || 0)) return (b.rating || 0) - (a.rating || 0)
      return (b.wins1v1 || 0) - (a.wins1v1 || 0)
    }
    if (b.xp !== a.xp) return b.xp - a.xp
    if ((b.accuracyRate || 0) !== (a.accuracyRate || 0)) return (b.accuracyRate || 0) - (a.accuracyRate || 0)
    return (b.wins1v1 || 0) - (a.wins1v1 || 0)
  })

  return list.slice(0, queryLimit).map((p, idx) => ({ ...p, pos: idx + 1 }))
}

/**
 * Subscrição em Tempo Real aos Rankings exclusivamente com Jogadores Humanos Reais (publicProfiles)
 */
export function subscribeRankings(
  districtFilter: string | ((players: RankingPlayer[]) => void) = 'all',
  mode: 'xp' | 'duelos' | 'rating' = 'xp',
  callback?: (players: RankingPlayer[]) => void,
  queryLimit: number = 50
): () => void {
  let effectiveDistrictFilter = 'all'
  let effectiveMode = mode
  let effectiveCallback = callback

  if (typeof districtFilter === 'function') {
    effectiveCallback = districtFilter
    effectiveDistrictFilter = 'all'
    effectiveMode = 'xp'
  } else {
    effectiveDistrictFilter = districtFilter
  }

  let currentHumans: RankingPlayer[] = []

  const emitRankings = () => {
    let list = [...currentHumans]

    if (effectiveDistrictFilter !== 'all') {
      list = list.filter((p) => (p.district || p.region || '').toLowerCase() === effectiveDistrictFilter.toLowerCase())
    }

    list.sort((a, b) => {
      if (mode === 'duelos') {
        if ((b.wins1v1 || 0) !== (a.wins1v1 || 0)) return (b.wins1v1 || 0) - (a.wins1v1 || 0)
        return (b.rating || 0) - (a.rating || 0)
      }
      if (mode === 'rating') {
        if ((b.rating || 0) !== (a.rating || 0)) return (b.rating || 0) - (a.rating || 0)
        return (b.wins1v1 || 0) - (a.wins1v1 || 0)
      }
      if (b.xp !== a.xp) return b.xp - a.xp
      if ((b.accuracyRate || 0) !== (a.accuracyRate || 0)) return (b.accuracyRate || 0) - (a.accuracyRate || 0)
      return (b.wins1v1 || 0) - (a.wins1v1 || 0)
    })

    const ranked = list.slice(0, queryLimit).map((p, idx) => ({
      ...p,
      pos: idx + 1,
    }))

    if (effectiveCallback) {
      effectiveCallback(ranked)
    }
  }

  let unsubPub: (() => void) | undefined
  let hasEmitted = false

  try {
    const pubRef = collection(db, 'publicProfiles')
    unsubPub = onSnapshot(
      query(pubRef, limit(500)),
      (snapshot) => {
        hasEmitted = true
        const nextHumans: RankingPlayer[] = []
        snapshot.docs.forEach((doc) => {
          try {
            if (!isSyntheticPlayer(doc.id, doc.data())) nextHumans.push(mapDocToRankingPlayer(doc.id, doc.data()))
          } catch (docErr) {
            console.warn('[RANKINGS] Erro ao mapear jogador:', doc.id, docErr)
          }
        })
        currentHumans = nextHumans
        emitRankings()
      },
      (err) => {
        console.warn('[RANKINGS] publicProfiles onSnapshot notice:', err)
        // Fallback robusto para getDocs se onSnapshot falhar ou tiver restrições de rede
        getDocs(query(pubRef, limit(500)))
          .then((snapshot) => {
            const nextHumans: RankingPlayer[] = []
            snapshot.docs.forEach((doc) => {
              try {
                if (!isSyntheticPlayer(doc.id, doc.data())) nextHumans.push(mapDocToRankingPlayer(doc.id, doc.data()))
              } catch (docErr) {
                console.warn('[RANKINGS] Erro no fallback ao mapear jogador:', doc.id, docErr)
              }
            })
            if (nextHumans.length > 0) {
              currentHumans = nextHumans
              emitRankings()
            }
          })
          .catch((fetchErr) => {
            console.warn('[RANKINGS] Fallback getDocs também falhou:', fetchErr)
          })
      }
    )

    // Fallback de segurança se onSnapshot não disparar em 2 segundos
    setTimeout(() => {
      if (!hasEmitted) {
        getDocs(query(pubRef, limit(500)))
          .then((snapshot) => {
            if (!hasEmitted && snapshot.docs.length > 0) {
              const nextHumans: RankingPlayer[] = []
              snapshot.docs.forEach((doc) => {
                try {
                  if (!isSyntheticPlayer(doc.id, doc.data())) nextHumans.push(mapDocToRankingPlayer(doc.id, doc.data()))
                } catch (docErr) {}
              })
              currentHumans = nextHumans
              emitRankings()
            }
          })
          .catch(() => {})
      }
    }, 2000)
  } catch (e) {
    console.warn('[RANKINGS] Erro no listener de publicProfiles:', e)
  }

  return () => {
    if (unsubPub) unsubPub()
  }
}

export interface DistrictCardData {
  name: string
  pos: number
  totalPlayers: number
  totalXp: number
  leader: RankingPlayer | null
  leaderName: string
  leaderXp: number
  leaderPhotoURL?: string
}

/**
 * Calcula os cartões dos 18 distritos + regiões com os dados reais de liderança e jogadores
 */
export function computeDistrictCards(players: RankingPlayer[]): DistrictCardData[] {
  const statsMap = computeDistrictStats(players)
  const result: DistrictCardData[] = []
  const sortedByXp = [...players].sort((a, b) => b.xp - a.xp)

  ALL_DISTRICTS_LIST.forEach((districtName) => {
    const stat = statsMap.get(districtName)
    const districtPlayers = sortedByXp.filter(
      (p) => (p.district || p.region || '').toLowerCase() === districtName.toLowerCase()
    )
    const leader = districtPlayers.length > 0 ? districtPlayers[0] : null

    result.push({
      name: districtName,
      pos: stat?.pos || 0,
      totalPlayers: stat?.players || 0,
      totalXp: stat?.xp || 0,
      leader,
      leaderName: leader ? leader.displayName : 'Sem líder ativo',
      leaderXp: leader ? leader.xp : 0,
      leaderPhotoURL: leader?.photoURL,
    })
  })

  return result.sort((a, b) => {
    if (a.pos > 0 && b.pos > 0) return a.pos - b.pos
    if (a.pos > 0) return -1
    if (b.pos > 0) return 1
    return a.name.localeCompare(b.name, 'pt-PT')
  })
}

export interface NearbyRankingsResult {
  userPlayer: RankingPlayer | null
  userRank: number | null
  rivalAbove: RankingPlayer | null
  xpToRivalAbove: number | null
  rivalBelow: RankingPlayer | null
  nearbyPlayers: RankingPlayer[]
  isTop10: boolean
  distanceToTop10: number | null
}

/**
 * Extrai os jogadores à volta do utilizador autenticado
 */
export function findUserNearbyRankings(
  rankedList: RankingPlayer[],
  userId?: string | null,
  rangeAbove = 3,
  rangeBelow = 2
): NearbyRankingsResult {
  if (!userId || rankedList.length === 0) {
    return {
      userPlayer: null,
      userRank: null,
      rivalAbove: null,
      xpToRivalAbove: null,
      rivalBelow: null,
      nearbyPlayers: [],
      isTop10: false,
      distanceToTop10: null,
    }
  }

  const userIndex = rankedList.findIndex((p) => p.uid === userId)
  if (userIndex === -1) {
    return {
      userPlayer: null,
      userRank: null,
      rivalAbove: null,
      xpToRivalAbove: null,
      rivalBelow: null,
      nearbyPlayers: [],
      isTop10: false,
      distanceToTop10: null,
    }
  }

  const userPlayer = rankedList[userIndex]
  const userRank = userPlayer.pos || userIndex + 1
  const rivalAbove = userIndex > 0 ? rankedList[userIndex - 1] : null
  const rivalBelow = userIndex < rankedList.length - 1 ? rankedList[userIndex + 1] : null
  const xpToRivalAbove = rivalAbove ? Math.max(0, rivalAbove.xp - userPlayer.xp) : null

  const startIndex = Math.max(0, userIndex - rangeAbove)
  const endIndex = Math.min(rankedList.length, userIndex + rangeBelow + 1)
  const nearbyPlayers = rankedList.slice(startIndex, endIndex)

  const isTop10 = userRank <= 10
  const distanceToTop10 = userRank > 10 ? userRank - 10 : null

  return {
    userPlayer,
    userRank,
    rivalAbove,
    xpToRivalAbove,
    rivalBelow,
    nearbyPlayers,
    isTop10,
    distanceToTop10,
  }
}
