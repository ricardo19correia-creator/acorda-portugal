import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { reserveGhostInPilot, tickGhostInPilot, type GhostProfile } from '../lib/duel-ghost-pilot.ts'
import { resolveDuelAnswer } from '../lib/duel-answer-transition.ts'
import type { DuelDocument, DuelQuestion } from '../lib/duel'

const start = 100_000
const seed = randomBytes(32).toString('hex')
const ghost: GhostProfile = {
  identity: { uid: 'synthetic-fixture', displayName: 'Lince do Atlântico', district: 'Porto', level: 1 },
  state: 'active', skill: 'normal',
}
const questions: DuelQuestion[] = Array.from({ length: 10 }, (_, i) => ({
  id: 'demo-' + i, question: 'Pergunta de teste ' + i, category: 'Portugal',
  options: (['A', 'B', 'C', 'D'] as const).map(key => ({ key, text: key })), correct: 'B',
}))
const waiting: DuelDocument = {
  id: 'pilot', code: 'AP-TEST', status: 'waiting', createdAt: start, expiresAt: start + 30_000,
  playerA: { uid: 'test-player', displayName: 'Participante de teste', level: 1, district: 'Vila Real',
    score: 0, correctCount: 0, currentQuestionIndex: 0, answers: [], finished: false },
  questions: [],
}
const reserve = (now: number, overrides?: { duel?: DuelDocument; human?: boolean; uid?: string; ghost?: GhostProfile; heartbeat?: number }) =>
  reserveGhostInPilot(overrides?.duel ?? waiting, overrides?.uid ?? 'test-player', overrides?.heartbeat ?? now,
    now, overrides?.human ?? false, overrides?.ghost ?? ghost, questions)
const reserveAt = start + 15_000
assert.equal(reserve(reserveAt - 1), null)
assert.equal(reserve(start + 30_000), null)
assert.equal(reserve(reserveAt, { human: true }), null)
assert.equal(reserve(reserveAt, { uid: 'other' }), null)
assert.equal(reserve(reserveAt, { heartbeat: reserveAt - 5000 }), null)
assert.equal(reserve(reserveAt, { duel: { ...waiting, status: 'cancelled' } }), null)
assert.equal(reserve(reserveAt, { ghost: { ...ghost, state: 'paused' } }), null)
assert.equal(reserve(reserveAt, { ghost: { ...ghost, state: 'retired' } }), null)
const match = reserve(reserveAt)!
assert.equal(match.status, 'matched')
assert.equal(reserve(reserveAt, { duel: match }), null)
assert.equal(reserve(reserveAt, { duel: { ...waiting, playerB: match.playerB } }), null)
assert.deepEqual(match.questions, questions)
assert.equal(waiting.playerB, undefined)
assert.equal(tickGhostInPilot(match, ghost, seed, match.startedAt! + 1000), match)
assert.equal(tickGhostInPilot(match, { ...ghost, identity: { ...ghost.identity, uid: 'other' } }, seed, match.startedAt! + 30_000), match)
const timeout = tickGhostInPilot(match, ghost, seed, match.playerB!.questionDeadline!)
assert.equal(timeout.playerB!.answers[0]!.status, 'TIMEOUT')
assert.equal(tickGhostInPilot(timeout, ghost, seed, match.playerB!.questionDeadline! + 1000), timeout)

for (const ghostFirst of [true, false]) {
  let round = structuredClone(match)
  for (let i = 0; i < 10; i++) {
    const before = round.playerA.questionStartedAt!
    const respond = (current: DuelDocument, at: number) => ({
      ...current, ...resolveDuelAnswer(current, 'test-player', i, 'B', (at - before) / 1000, at, 60_000).updates,
    })
    if (ghostFirst) {
      round = tickGhostInPilot(round, ghost, seed, before + 15_001)
      assert.equal(round.roundIndex, i)
      assert.equal(tickGhostInPilot(round, ghost, seed, before + 15_001), round)
      round = respond(round, before + 20_000)
    } else {
      round = respond(round, before + 2000)
      assert.equal(round.roundIndex, i)
      round = tickGhostInPilot(round, ghost, seed, before + 15_001)
    }
    assert.equal(round.roundIndex, i + 1)
    assert.equal(round.playerA.currentQuestionIndex, round.playerB!.currentQuestionIndex)
  }
  assert.equal(round.status, 'finished')
  assert.deepEqual(round.playerA.answers.map(a => a.questionId), round.playerB!.answers.map(a => a.questionId))
  assert.equal(round.playerB!.answers.length, 10)
  assert.equal(tickGhostInPilot(round, ghost, seed, round.finishedAt! + 30_000), round)
  assert.deepEqual(round.rewardsClaimed, {})
}
console.log('PASS: prioridade humana, cancelamento e reserva repetida; pausa/retirada de novas partidas; 10 rondas sincronizadas em ambas as ordens, tempo limite e ausência de prémios reais.')

import { tickCompetitionGhostInPilot } from '../lib/duel-ghost-pilot.ts'
import { answerMatch, matchView, ROUND_MS, type CompetitionMatch } from '../lib/competition-core.ts'
let league: CompetitionMatch = {
  id: 'TESTLEAGUE', kind: 'ranked', state: 'playing', round: 0, deadline: start + ROUND_MS,
  participantIds: ['test-player', ghost.identity.uid], createdAt: start, winner: null, reason: null, settled: false,
  players: ['test-player', ghost.identity.uid].map(uid =>
    ({ uid, name: uid, district: 'Porto', rating: 1000, arena: '', answers: [], heartbeat: start })),
  questions: questions.map(q => ({ id: String(q.id), question: q.question, options: q.options.map(o => o.text),
    correct: 1, explanation: 'Teste', category: q.category })),
}
for (let i = 0; i < 10; i++) {
  const started = league.deadline - ROUND_MS
  const later = started + 15_001
  league.players[0]!.heartbeat = later
  const early = tickCompetitionGhostInPilot(league, ghost, seed, started + 1000)
  assert.equal(early.players[1]!.answers.length, i)
  assert.equal(early.players[1]!.heartbeat, started + 1000); assert.notEqual(early, league)
  const hidden = matchView(early, 'test-player', started + 1000)
  assert.equal(hidden.reveal, null)
  assert.ok(hidden.question && !('correct' in hidden.question))
  assert.ok(!('answers' in hidden.players[1]!))
  assert.equal(answerMatch(league, 'test-player', i, 1, started + 2000), true)
  league = tickCompetitionGhostInPilot(league, ghost, seed, later)
  if (league.state === 'playing') {
    // When the rival skips, the original league engine closes the question.
    league = tickCompetitionGhostInPilot(league, ghost, seed, league.deadline)
    assert.equal(league.players[1]!.answers[i]!.choice, -1)
  }
  assert.equal(league.state, 'reveal')
  assert.equal(league.players[1]!.answers.length, i + 1)
  league.players[0]!.heartbeat = league.deadline
  league = tickCompetitionGhostInPilot(league, ghost, seed, league.deadline)
}
assert.equal(league.state, 'finished')
assert.equal(league.settled, false)
assert.equal(league.rewards, undefined)
console.log('PASS: Liga Portuguesa, 10 rondas no motor do servidor, respostas protegidas antes da revelação, sem efeitos em classificações ou prémios.')
