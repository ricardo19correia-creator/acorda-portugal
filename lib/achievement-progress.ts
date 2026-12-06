import { ACHIEVEMENTS_LIST, type AchievementItem } from '@/data/achievements'
import { getCanonicalCategoryData, CANONICAL_PROFILE_CATEGORIES } from '@/lib/category-registry'
import { calculateLevelProgress } from '@/lib/progression'

export type AchievementStatus = AchievementItem & {
  currentProgress: number
  isCompleted: boolean
  isClaimed: boolean
  canClaim: boolean
  verificationPending?: boolean
}
export type VerifiedAchievementProgress = { duelsWon: number; districtsFaced: number; duelBestStreak: number; nationalRank: number | null; rankingIncomplete?: boolean }
export const count = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0

// A previous set(..., {merge:true}) wrote dotted field names literally. Recover
// the highest recorded snapshot without adding mirrored values together.
export function readCategoryStats(data: Record<string, any>): Record<string, any> {
  const result = { ...(data.categoryStats || {}) }
  for (const [key, value] of Object.entries(data)) {
    if (!key.startsWith('categoryStats.') || !value || typeof value !== 'object') continue
    const category = key.slice('categoryStats.'.length)
    const old = result[category] || {}
    const legacy = value as Record<string, any>
    const total = Math.max(count(old.totalQuestions ?? old.total), count(legacy.totalQuestions ?? legacy.total))
    const correct = Math.min(total, Math.max(count(old.correctAnswers ?? old.correct), count(legacy.correctAnswers ?? legacy.correct)))
    result[category] = {
      ...legacy, ...old, totalQuestions: total, total, correctAnswers: correct, correct,
      gamesPlayed: Math.max(count(old.gamesPlayed ?? old.games), count(legacy.gamesPlayed ?? legacy.games)),
      score: Math.max(count(old.score), count(legacy.score)), accuracy: total ? Math.round(correct / total * 100) : 0,
    }
  }
  return result
}

export function longestCorrectStreak(answers: readonly { isCorrect?: boolean }[]): number {
  let best = 0, current = 0
  for (const answer of answers) {
    current = answer?.isCorrect === true ? current + 1 : 0
    best = Math.max(best, current)
  }
  return best
}

const districtNames = new Set(['aveiro','beja','braga','braganca','castelo branco','coimbra','evora','faro','guarda','leiria','lisboa','portalegre','porto','santarem','setubal','viana do castelo','vila real','viseu','acores','madeira'])
export function summarizeRealDuels(uid: string, records: { id: string; data: Record<string, any> }[]) {
  const seen = new Set<string>(), districts = new Set<string>()
  let duelsWon = 0, duelBestStreak = 0
  for (const { id, data } of records) {
    if (seen.has(id)) continue
    seen.add(id)
    const a = data.playerA, b = data.playerB
    if (data.status !== 'finished' || !a?.uid || !b?.uid || a.uid === b.uid) continue
    if (data.winnerUid !== null && data.winnerUid !== a.uid && data.winnerUid !== b.uid) continue
    if ([a,b].some(p => p.isNpc === true || p.isBot === true || (p.playerType && p.playerType !== 'human') || /^(bot_|npc_|guest_)/i.test(p.uid))) continue
    const player = a.uid === uid ? a : b.uid === uid ? b : null
    if (!player) continue
    if (data.winnerUid === uid) duelsWon++
    const opponent = a.uid === uid ? b : a
    const district = typeof opponent.district === 'string' ? opponent.district.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase() : ''
    if (districtNames.has(district)) districts.add(district)
    if (Array.isArray(player.answers)) duelBestStreak = Math.max(duelBestStreak, longestCorrectStreak(player.answers))
  }
  return { duelsWon, districtsFaced: districts.size, duelBestStreak }
}

export function achievementStatuses(data: Record<string, any>, verified: VerifiedAchievementProgress, coins: number, xp: number, completed: Record<string, unknown> = {}, claims: Record<string, unknown> = {}): AchievementStatus[] {
  const categories = readCategoryStats(data)
  const category = (id: string) => getCanonicalCategoryData(categories, id, CANONICAL_PROFILE_CATEGORIES.find(c => c.id === id)?.aliases || [])
  const answered = count(data.questionsAnswered ?? data.totalQuestions ?? data.stats?.totalQuestions ?? data['stats.totalQuestions'])
  const correct = Math.min(answered, count(data.correctAnswers ?? data.stats?.correctAnswers ?? data['stats.correctAnswers']))
  const streak = Math.min(10, Math.max(count(data.bestStreak), verified.duelBestStreak))
  const values: Record<string, number> = {
    gamesPlayed: count(data.gamesPlayed ?? data.stats?.totalGames ?? data['stats.totalGames']),
    questionsAnswered: answered,
    correctAnswers: correct,
    historyCultureAnswered: category('historia').totalQuestions + category('cultura').totalQuestions,
    level: calculateLevelProgress(xp).currentLevel.level,
    duelsWon: verified.duelsWon,
    bestStreak: streak,
    perfectionGoals: Number(streak >= 10) + Number(correct >= 500),
    historiaCorrect: category('historia').correctAnswers,
    geografiaCorrect: category('geografia').correctAnswers,
    desportoCorrect: category('desporto').correctAnswers,
    culturaCorrect: category('cultura').correctAnswers,
    simbolosCorrect: category('simbolos').correctAnswers,
    atualidadeCorrect: category('atualidade').correctAnswers,
    politicaCorrect: category('portugal-politico').correctAnswers,
    cienciaCorrect: category('ciencia-tecnologia').correctAnswers,
    empresasCorrect: category('empresas-portuguesas').correctAnswers,
    personalidadesCorrect: category('personalidades').correctAnswers,
    mundoCorrect: category('mundo').correctAnswers,
    visualCorrect: category('desafio-visual').correctAnswers,
    vaultOpened: count(data.dailyVault?.totalOpened),
    districtGames: count(data.districtGamesPlayed),
    districtsFaced: verified.districtsFaced,
    coins: count(coins),
    malucoGames: count(data.malucoGamesPlayed ?? category('maluco').gamesPlayed),
    malucoCorrect: count(data.malucoCorrectAnswers ?? category('maluco').correctAnswers),
    isFounder: data.isFounder === true ? 1 : 0,
    isTop10: verified.nationalRank !== null && verified.nationalRank > 0 && verified.nationalRank <= 10 ? 1 : 0,
    isTop1: verified.nationalRank === 1 ? 1 : 0,
  }
  return ACHIEVEMENTS_LIST.map(ach => {
    const progress = count(values[ach.statKey])
    const verificationPending = (ach.statKey === 'isTop10' || ach.statKey === 'isTop1') && verified.rankingIncomplete === true && completed[ach.id] !== true
    const isCompleted = completed[ach.id] === true || (!verificationPending && progress >= ach.maxProgress)
    // Keep already paid legacy rewards protected, including literal dotted fields.
    // A legacy claim alone does NOT prove the milestone was earned.
    const isClaimed = claims[ach.id] === true || data.claimedAchievements?.[ach.id] === true || data['claimedAchievements.' + ach.id] === true
    return { ...ach, currentProgress: isCompleted ? ach.maxProgress : verificationPending ? 0 : Math.min(progress, ach.maxProgress), isCompleted, isClaimed, canClaim: isCompleted && !isClaimed, ...(verificationPending ? { verificationPending: true } : {}) }
  })
}
