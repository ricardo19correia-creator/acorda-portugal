import { calculateLevelProgress } from '@/lib/progression'
import { extractUserXp } from '@/lib/economy-helpers'

/** One total, calculated from the transaction's private user document. Never
 * increment the public mirror independently (it can be missing or out of date). */
export function xpProgress(data: unknown, earned = 0) {
  const xp = extractUserXp(data, 0) + earned
  return { xp, level: calculateLevelProgress(xp).currentLevel.level }
}

/** Answer letters on screen are shuffled, unlike the registry's labels. */
export function isVerifiedAnswer(question: {options: unknown[]; correctAnswer: number}, answer: {selectedOption?: unknown; selectedAnswerText?: unknown}) {
  if (!['A', 'B', 'C', 'D'].includes(String(answer.selectedOption))) return false
  if (typeof answer.selectedAnswerText === 'string') {
    const expected = question.options[question.correctAnswer]
    return typeof expected === 'string' && answer.selectedAnswerText.trim() === expected.trim()
  }
  // Compatibility with already-open older clients.
  return answer.selectedOption === ['A', 'B', 'C', 'D'][question.correctAnswer]
}

import { EMERGENCY_FALLBACK_QUESTIONS } from '@/lib/emergency-questions'
export function emergencyXpQuestion(id: string) {
  const q = EMERGENCY_FALLBACK_QUESTIONS.find(q => String(q.id) === id)
  return q ? {...q, options:q.options.map(o=>o.text), correctAnswer:q.correctAnswer ?? 0} : null
}
