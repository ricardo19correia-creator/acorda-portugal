import type { MasteryAdvancement } from '@/lib/journey'
import { auth } from '@/lib/firebase'
import { calculateLevelProgress } from '@/lib/progression'
import type { MatchAnswerPayload } from '@/lib/category-registry'
import { submitXpReward } from '@/lib/pending-xp'

export interface AwardMatchRewardParams {
  userId: string
  matchId: string
  categorySlug: string
  categoryName?: string
  matchType?: 'solo_quiz' | 'duel_1v1' | 'conquista_distrito' | 'desafio_cidade' | 'modo_aleatorio'
  gameType?: 'normal' | 'event' | '1v1' | 'multiplayer'
  eventId?: string | null
  district?: string
  city?: string
  correctAnswers: number
  totalQuestions: number
  score: number
  bestStreak?: number
  difficultyMultiplier?: number
  isWinner?: boolean
  isDraw?: boolean
  answeredQuestionIds?: string[]
  answers?: MatchAnswerPayload[]
}

export interface UnlockedAchievementInfo {
  id: string
  title: string
  icon: string
  description?: string
}

export interface CompletedMissionInfo {
  id: string
  title: string
  reward: string
}

export interface MatchRewardOutcome {
  alreadyProcessed: boolean
  matchId: string
  xpEarned: number
  coinsEarned: number
  oldXp: number
  newTotalXp: number
  oldCoins: number
  newTotalCoins: number
  oldLevel: number
  newLevel: number
  leveledUp: boolean
  levelTitle: string
  oldStreak: number
  newStreak: number
  unlockedAchievements: UnlockedAchievementInfo[]
  completedMissions: CompletedMissionInfo[]
  categoryStats?: Record<string, any>
  masteryAdvancements?: MasteryAdvancement[]
  dailyMissions?: any
}

export async function awardMatchReward(params: AwardMatchRewardParams): Promise<MatchRewardOutcome> {
  const {userId, matchId, categorySlug, categoryName, matchType = 'solo_quiz', gameType = 'normal', eventId,
    score, correctAnswers, totalQuestions, bestStreak, difficultyMultiplier, district, city, answers = []} = params
  if (!auth.currentUser || auth.currentUser.uid !== userId || !matchId) throw new Error('Sessão inválida.')
  if (matchType === 'duel_1v1') throw new Error('Usa a recompensa oficial do duelo.')
  const isEvent = gameType === 'event' && !!eventId
  const response = await submitXpReward(userId, isEvent ? '/api/events/record-match' : '/api/quiz/complete', matchId, {
    gameId: matchId, matchId, categorySlug, categoryName, matchType, gameType, eventId, score,
    correctCount: correctAnswers, correctAnswers, totalQuestions, bestStreak, difficultyMultiplier, district, city, answers,
  })
  const data = response.data || response
  if (!Number.isFinite(data.newTotalXp)) throw new Error('O servidor não confirmou o total de XP.')
  const outcome: MatchRewardOutcome = {
    alreadyProcessed: Boolean(data.alreadyProcessed), matchId,
    xpEarned: data.xpReward ?? 0, coinsEarned: data.coinReward ?? 0,
    oldXp: data.oldXp ?? data.newTotalXp, newTotalXp: data.newTotalXp,
    oldCoins: data.oldCoins ?? data.newTotalCoins, newTotalCoins: data.newTotalCoins,
    oldLevel: data.oldLevel ?? calculateLevelProgress(data.newTotalXp).currentLevel.level,
    newLevel: calculateLevelProgress(data.newTotalXp).currentLevel.level,
    leveledUp: Boolean(data.leveledUp), levelTitle: calculateLevelProgress(data.newTotalXp).currentLevel.title,
    oldStreak: data.oldStreak ?? 0, newStreak: data.newStreak ?? 0,
    unlockedAchievements: data.unlockedAchievements || [], completedMissions: data.completedMissions || [],
    categoryStats: data.categoryStats,
    masteryAdvancements: data.masteryAdvancements,
  }
  if (auth.currentUser?.uid === userId && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('profile_updated', { detail: { uid:userId, xp:outcome.newTotalXp, level:outcome.newLevel, coins:outcome.newTotalCoins, streak:outcome.newStreak, categoryStats:outcome.categoryStats } }))
  }
  return outcome
}
