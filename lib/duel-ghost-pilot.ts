import { createHmac } from 'node:crypto'
import { resolveDuelAnswer } from './duel-answer-transition'
import type { DuelAnswer, DuelDocument, DuelPlayerData, DuelQuestion } from './duel'

export const GHOST_WAIT_MS = 15_000
export const GHOST_QUESTION_MS = 60_000
type Skill = 'easy' | 'normal' | 'hard'
type Option = DuelAnswer['selectedOption']
type PublicIdentity = Pick<DuelPlayerData, 'uid' | 'displayName' | 'district' | 'level' | 'photoURL'>
export type GhostProfile = {
  identity: PublicIdentity
  state: 'active' | 'paused' | 'retired'
  skill: Skill
}
type Waiting = { state: 'waiting' | 'cancelled' | 'matched'; userId: string; createdAt: number; heartbeatAt: number }
const RATE = { easy: 0.39, normal: 0.59, hard: 0.76 } satisfies Record<Skill, number>

// This decision is for the isolated pilot. The host must take the same
// transaction lock for cancellation, real-player joins and fallback.
export function mayReserveGhost(
  ticket: Waiting,
  callerUid: string,
  now: number,
  hasHumanOpponent: boolean,
  ghost: GhostProfile,
) {
  return ticket.state === 'waiting' && ticket.userId === callerUid &&
    !hasHumanOpponent && ghost.state === 'active' && ghost.identity.uid !== callerUid &&
    now >= ticket.createdAt + GHOST_WAIT_MS && now < ticket.createdAt + 30_000 &&
    now >= ticket.heartbeatAt && now - ticket.heartbeatAt < 5_000
}

function draw(seed: string, duelId: string, round: number, tag: string) {
  const hash = createHmac('sha256', seed).update(JSON.stringify([duelId, round, tag])).digest()
  return hash.readUInt32BE() / 2 ** 32
}

export function reserveGhostInPilot(
  duel: DuelDocument,
  actorUid: string,
  heartbeatAt: number,
  now: number,
  hasHumanOpponent: boolean,
  ghost: GhostProfile,
  questionBank: DuelQuestion[],
): DuelDocument | null {
  if (duel.status !== 'waiting' || duel.playerB || now >= duel.expiresAt ||
      !mayReserveGhost({ state: 'waiting', userId: duel.playerA.uid, createdAt: duel.createdAt, heartbeatAt },
        actorUid, now, hasHumanOpponent, ghost)) return null
  if (questionBank.length !== 10 || new Set(questionBank.map(q => q.id)).size !== 10 ||
      questionBank.some(q => q.options.length !== 4 || new Set(q.options.map(o => o.key)).size !== 4 ||
        !q.options.some(o => o.key === q.correct))) throw new Error('Banco inválido para o piloto')
  const startedAt = now + 3500
  const clock = { questionStartedAt: startedAt, questionDeadline: startedAt + GHOST_QUESTION_MS }
  // Whitelist the public fields; the controller registry never goes in the duel.
  const { uid, displayName, district, level, photoURL } = ghost.identity
  return {
    ...duel, status: 'matched', startedAt, expiresAt: now + 15 * 60_000,
    playerUids: [duel.playerA.uid, uid], playerA: { ...duel.playerA, ...clock },
    playerB: { uid, displayName, district, level, photoURL: photoURL ?? null, ...clock,
      answers: [], score: 0, correctCount: 0, currentQuestionIndex: 0, finished: false },
    questions: structuredClone(questionBank), roundIndex: 0, winnerUid: null, winnerReason: null, rewardsClaimed: {}, rematch: null,
  }
}

/** Idempotent round tick. Apply returned updates with a transaction in a future storage adapter. */
export function tickGhostInPilot(duel: DuelDocument, ghost: GhostProfile, seed: string, now: number): DuelDocument {
  const player = duel.playerB
  const round = duel.roundIndex
  if (seed.length < 32) throw new Error('Segredo do motor inválido')
  if (player?.uid !== ghost.identity.uid || !['matched', 'playing'].includes(duel.status) ||
      now >= duel.expiresAt || round === undefined || player.finished ||
      player.answers.some(a => a.questionIndex === round)) return duel
  const start = player.questionStartedAt
  const deadline = player.questionDeadline
  const question = duel.questions[round]
  if (start == null || deadline == null || !question || deadline <= start) return duel
  const planned = Math.min(deadline, start + 3500 + Math.floor(draw(seed, duel.id, round, 'delay') * 11_501))
  if (now < planned) return duel
  const misses = question.options.filter(o => o.key !== question.correct)
  const chance = draw(seed, duel.id, round, 'answer')
  const option: Option =
    now >= deadline || draw(seed, duel.id, round, 'skip') < 0.045 ? null :
    chance < RATE[ghost.skill] ? question.correct : misses[Math.floor(draw(seed, duel.id, round, 'wrong') * misses.length)]!.key
  const answeredAt = now
  const { updates } = resolveDuelAnswer(duel, player.uid, round, option,
    Math.min(deadline - start, answeredAt - start) / 1000, answeredAt, GHOST_QUESTION_MS)
  return updates ? { ...duel, ...updates } : duel
}

// Prefer the server-authoritative competition engine for any future rollout.
import { advanceMatch, answerMatch, ROUND_MS } from './competition-core'
import type { CompetitionMatch } from './competition-core'

export function tickCompetitionGhostInPilot(
  match: CompetitionMatch, ghost: GhostProfile, seed: string, now: number,
): CompetitionMatch {
  if (seed.length < 32) throw new Error('Segredo do motor inválido')
  const lookup = (m: CompetitionMatch) => m.players.find(p => p.uid === ghost.identity.uid)
  if (!['ranked','ai'].includes(match.kind) || !['playing', 'reveal'].includes(match.state) ||
      match.players.length !== 2 || !lookup(match)) return match
  const next = structuredClone(match)
  const bot = lookup(next)!
  bot.heartbeat = now
  advanceMatch(next, now)
  if (next.state !== 'playing' || bot.answers.length !== next.round) return next
  const start = next.deadline - ROUND_MS
  const due = start + 3500 + Math.floor(draw(seed, next.id, next.round, 'delay') * 11_501)
  const q = next.questions[next.round]
  if (!q || now < due || draw(seed, next.id, next.round, 'skip') < 0.045) return next
  const wrong = q.options.map((_, i) => i).filter(i => i !== q.correct)
  const choice = draw(seed, next.id, next.round, 'answer') < RATE[ghost.skill] ?
    q.correct : wrong[Math.floor(draw(seed, next.id, next.round, 'wrong') * wrong.length)]!
  answerMatch(next, bot.uid, next.round, choice, now)
  advanceMatch(next, now)
  return next
}
