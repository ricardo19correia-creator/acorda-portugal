import assert from 'node:assert/strict'
import type { DuelDocument, DuelPlayerData, DuelQuestion } from '../lib/duel'
import { resolveDuelAnswer } from '../lib/duel-answer-transition.ts'

const TIME = 60_000
const START = 100_000
const questions: DuelQuestion[] = Array.from({ length: 10 }, (_, i) => ({
  id: 'q' + i,
  question: 'Pergunta ' + i,
  category: 'Portugal',
  options: [
    { key: 'A', text: 'Opção 3' },
    { key: 'B', text: 'Opção 1' },
    { key: 'C', text: 'Opção 4' },
    { key: 'D', text: 'Opção 2' },
  ],
  correct: 'B',
}))

function player(uid: string): DuelPlayerData {
  return {
    uid, displayName: uid, level: 1, district: 'Portugal',
    score: 0, correctCount: 0, currentQuestionIndex: 0,
    questionStartedAt: START, questionDeadline: START + TIME, answers: [], finished: false,
  }
}
function create(): DuelDocument {
  return {
    id: 'duel_test', code: 'AP-TEST', status: 'matched',
    roundIndex: 0, createdAt: START, startedAt: START, expiresAt: START + 900_000,
    playerA: player('A'), playerB: player('B'), questions: structuredClone(questions),
  }
}
function answer(d: DuelDocument, uid: string, index: number, option: 'A' | 'B' | 'C' | 'D' | null, now: number, seconds = 5) {
  const { updates, result } = resolveDuelAnswer(d, uid, index, option, seconds, now, TIME)
  return { duel: { ...d, ...updates }, updates, result }
}
function checkRound(d: DuelDocument, index: number) {
  assert.equal(d.roundIndex, index)
  assert.equal(d.playerA.currentQuestionIndex, index)
  assert.equal(d.playerB!.currentQuestionIndex, index)
  assert.deepEqual(d.questions, questions)
  if (index < questions.length) {
    assert.deepEqual(d.questions[d.playerA.currentQuestionIndex], d.questions[d.playerB!.currentQuestionIndex])
  }
}

for (const firstUid of ['A', 'B']) {
  const secondUid = firstUid === 'A' ? 'B' : 'A'
  let d = create()
  checkRound(d, 0)
  for (let i = 0; i < 10; i++) {
    const start = d.playerA.questionStartedAt!
    const original = structuredClone(d)
    const first = answer(d, firstUid, i, 'B', start + 5000)
    assert.deepEqual(d, original, 'Transaction input is not mutated')
    d = first.duel
    checkRound(d, i)
    assert.equal(d.status, 'playing')
    assert.equal(d.playerA.finished, false)
    assert.equal(d.playerB!.finished, false)
    assert.equal(d.playerA.questionDeadline, start + TIME)
    assert.equal(d.playerB!.questionDeadline, start + TIME)
    // Duplicate request after a reload or transaction retry is idempotent.
    const reloaded = JSON.parse(JSON.stringify(d)) as DuelDocument
    const duplicate = answer(reloaded, firstUid, i, 'A', start + 8000)
    assert.equal(duplicate.updates, undefined)
    assert.deepEqual(duplicate.duel, d)
    assert.equal(duplicate.result.status, 'CORRECT')
    // A faster player cannot answer the next question early.
    assert.throws(() => answer(d, firstUid, i + 1, 'B', start + 9000), /já não está ativa/)
    const second = answer(d, secondUid, i, null, start + TIME, 60)
    d = second.duel
    checkRound(d, i + 1)
    if (i < 9) {
      assert.equal(d.playerA.questionStartedAt, start + TIME)
      assert.equal(d.playerB!.questionStartedAt, start + TIME)
      assert.equal(d.playerA.questionDeadline, start + 2 * TIME)
      assert.equal(d.playerB!.questionDeadline, start + 2 * TIME)
    }
  }
  assert.equal(d.status, 'finished')
  assert.equal(d.winnerUid, firstUid)
  assert.equal(d.playerA.finished, true)
  assert.equal(d.playerB!.finished, true)
  assert.equal(d.playerA.questionDeadline, null)
  assert.equal(d.playerB!.questionDeadline, null)
  assert.deepEqual(d.playerA.answers.map(a => a.questionId), d.playerB!.answers.map(a => a.questionId))
  console.log('PASS: 10 sincronizadas, ' + firstUid + ' responde primeiro; opções, timeout, duplicados e vencedor')
}

let d = create()
d = answer(d, 'A', 0, null, START + TIME, 60).duel
checkRound(d, 0)
d = answer(d, 'B', 0, null, START + TIME + 1, 60).duel
checkRound(d, 1)
assert.equal(d.playerA.score, 0)
assert.equal(d.playerB!.score, 0)
console.log('PASS: timeout simultâneo avança os dois')

// A personal time extension must not change the question for either player.
d = create()
d.playerB!.questionDeadline! += 15_000
d = answer(d, 'A', 0, 'B', START + 5000).duel
checkRound(d, 0)
assert.equal(d.playerB!.questionDeadline, START + TIME + 15_000)
d = answer(d, 'B', 0, 'B', START + TIME + 10_000).duel
checkRound(d, 1)
assert.equal(d.playerB!.score, 100)
assert.equal(d.playerA.questionDeadline, d.playerB!.questionDeadline)
console.log('PASS: ajuda congela tempo individual sem dessincronizar perguntas')

// Existing duels that were already underway at deployment remain playable.
d = create()
delete d.roundIndex
d = answer(d, 'A', 0, 'B', START + 1000).duel
assert.equal(d.playerA.currentQuestionIndex, 1)
assert.equal(d.playerB!.currentQuestionIndex, 0)
d.status = 'finished'
assert.throws(() => answer(d, 'B', 0, 'B', START + 2000), /já não está ativo/)
console.log('PASS: compatibilidade com duelos antigos e proteção após fim')
