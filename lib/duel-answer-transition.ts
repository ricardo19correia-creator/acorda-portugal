import type { DuelAnswer, DuelAnswerStatus, DuelDocument, DuelPlayerData, DuelStatus } from './duel'

/**
 * Calculate the entire answer update from a single Firestore transaction snapshot.
 * New matches have a shared roundIndex; old matches already in progress retain
 * their original independent progress until they finish.
 */
export function resolveDuelAnswer(
  duel: DuelDocument,
  userUid: string,
  questionIndex: number,
  selectedOption: DuelAnswer['selectedOption'],
  timeSpentSeconds: number,
  now: number,
  questionTimeMs: number,
): {
  updates?: Partial<DuelDocument> & { player2?: DuelPlayerData }
  result: { isCorrect: boolean; status: DuelAnswerStatus; isDuelFinished: boolean }
} {
  const isPlayerA = duel.playerA.uid === userUid
  const isPlayerB = duel.playerB?.uid === userUid
  if (!isPlayerA && !isPlayerB) throw new Error('Não pertences a este duelo.')

  const source = isPlayerA ? duel.playerA : duel.playerB!
  const other = isPlayerA ? duel.playerB : duel.playerA
  const previous = source.answers.find(a => a.questionIndex === questionIndex)
  if (previous) {
    return { result: { isCorrect: previous.isCorrect, status: previous.status, isDuelFinished: duel.status === 'finished' } }
  }

  if (!['matched', 'playing'].includes(duel.status) || source.finished || !other) {
    throw new Error('Este duelo já não está ativo.')
  }

  const sharedRound = typeof duel.roundIndex === 'number'
  const activeIndex = duel.roundIndex ?? source.currentQuestionIndex
  const question = duel.questions[questionIndex]
  if (!Number.isInteger(questionIndex) || questionIndex !== activeIndex || !question) {
    throw new Error('Esta pergunta já não está ativa.')
  }
  if (selectedOption !== null && !question.options.some(option => option.key === selectedOption)) {
    throw new Error('Resposta inválida.')
  }

  // Retain the existing mobile network and presentation grace period.
  const isOverdue = source.questionDeadline && now > source.questionDeadline + 15_000
  const effectiveOption = isOverdue ? null : selectedOption
  const isCorrect = effectiveOption !== null && question.correct === effectiveOption
  const status: DuelAnswerStatus = effectiveOption === null ? 'TIMEOUT' : isCorrect ? 'CORRECT' : 'WRONG'
  const newAnswer: DuelAnswer = {
    questionId: question.id,
    questionIndex,
    selectedOption: effectiveOption,
    correctOption: question.correct,
    isCorrect,
    status,
    pointsAwarded: isCorrect ? 100 : 0,
    answeredAt: now,
    timeSpentSeconds,
  }
  const player: DuelPlayerData = {
    ...source,
    answers: [...source.answers, newAnswer],
    score: source.score + newAnswer.pointsAwarded,
    correctCount: source.correctCount + (isCorrect ? 1 : 0),
  }
  const opponent = { ...other }
  const nextIndex = questionIndex + 1
  const isLastQuestion = nextIndex >= duel.questions.length
  const advance = (p: DuelPlayerData) => {
    p.currentQuestionIndex = nextIndex
    p.finished = isLastQuestion
    p.finishedAt = isLastQuestion ? now : null
    p.questionStartedAt = isLastQuestion ? null : now
    p.questionDeadline = isLastQuestion ? null : now + questionTimeMs
  }

  // A single answer locks that player on this question. Only the second
  // committed answer (including TIMEOUT) advances BOTH players atomically.
  let roundIndex = duel.roundIndex
  if (sharedRound) {
    if (opponent.answers.some(a => a.questionIndex === questionIndex)) {
      advance(player)
      advance(opponent)
      roundIndex = nextIndex
    }
  } else {
    advance(player)
  }

  const playerA = isPlayerA ? player : opponent
  const playerB = isPlayerA ? opponent : player
  let newStatus: DuelStatus = duel.status === 'matched' ? 'playing' : duel.status
  let winnerUid = duel.winnerUid ?? null
  let winnerReason = duel.winnerReason ?? null
  let finishedAt = duel.finishedAt ?? null

  if (playerA.finished && playerB.finished) {
    newStatus = 'finished'
    finishedAt = now
    const timeA = playerA.answers.reduce((acc, a) => acc + (a.timeSpentSeconds || 0), 0)
    const timeB = playerB.answers.reduce((acc, a) => acc + (a.timeSpentSeconds || 0), 0)
    if (playerA.score > playerB.score || (playerA.score === playerB.score && timeA < timeB)) {
      winnerUid = playerA.uid
      winnerReason = 'score'
    } else if (playerB.score > playerA.score || (playerA.score === playerB.score && timeB < timeA)) {
      winnerUid = playerB.uid
      winnerReason = 'score'
    } else {
      winnerUid = null
      winnerReason = 'draw'
    }
  }

  return {
    updates: {
      ...(sharedRound ? { roundIndex } : {}),
      status: newStatus,
      winnerUid,
      winnerReason,
      finishedAt,
      playerA,
      playerB,
      player2: playerB,
    },
    result: { isCorrect, status, isDuelFinished: newStatus === 'finished' },
  }
}
