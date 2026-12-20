export const OFFICIAL_QUESTION_PRICE_CENTS = 299
export const OFFICIAL_QUESTION_COLLECTION = 'officialQuestionRequests'
export const OFFICIAL_QUESTION_ROUND = 'officialCommunityQuestions'

export type OfficialQuestionState = 'submitted' | 'quoted' | 'checkout' | 'rejected' | 'published' | 'cancelled'
export type OfficialQuestionPreview = {
  question: string
  options: [string, string, string, string]
  correctIndex: number
  explanation: string
  source: string
  imagePath: string
}

export function cleanQuestionText(value: unknown, min: number, max: number): string | null {
  if (typeof value !== 'string') return null
  const text = value.normalize('NFC').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()
  return text.length >= min && text.length <= max ? text : null
}

export function officialQuestionSource(value: unknown): string | null {
  const clean = cleanQuestionText(value, 9, 400)
  try {
    if (!clean) return null
    const u = new URL(clean)
    return u.protocol === 'https:' && u.hostname.includes('.') && !u.username && !u.password ? u.href : null
  } catch { return null }
}

const normalizeOption = (v: string) => v.toLocaleLowerCase('pt-PT').replace(/\s+/gu, ' ')

export function officialQuestionPreview(data: Record<string, unknown>): OfficialQuestionPreview | null {
  const question = cleanQuestionText(data.question, 12, 180)
  const explanation = cleanQuestionText(data.explanation, 12, 400)
  const source = officialQuestionSource(data.source)
  const imagePath = data.imagePath === '' || !data.imagePath ? '/images/hero-portugal.jpg' : data.imagePath
  const options = Array.isArray(data.options) ? data.options.map(v => cleanQuestionText(v, 1, 96)) : []
  const i = data.correctIndex
  if (!question || !explanation || !source || typeof imagePath !== 'string' ||
      !/^\/images\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:png|webp|jpe?g)$/i.test(imagePath) ||
      options.length !== 4 || options.some(v => !v) ||
      new Set(options.map(v => normalizeOption(v || ''))).size !== 4 ||
      typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i > 3) return null
  return { question, options: options as OfficialQuestionPreview['options'], correctIndex: i, explanation, source, imagePath }
}

export function formatOfficialQuestionPrice(cents: number) {
  return new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(cents / 100)
}

export function matchesOfficialQuestionPayment(input: {
  mode: string | null
  status: string | null
  paymentStatus: string
  currency: string | null
  amount: number | null
  quotedCents: number
  reference: string | null
  revision: string
}) {
  return input.mode === 'payment' && input.status === 'complete' && input.paymentStatus === 'paid' &&
    input.currency === 'eur' && Number.isSafeInteger(input.quotedCents) && input.quotedCents > 0 &&
    input.amount === input.quotedCents && input.reference === input.revision
}

export function officialQuestionAnswer(input: { pick: unknown; correctIndex: number; prior: number | null }) {
  if (typeof input.pick !== 'number' || !Number.isInteger(input.pick) || input.pick < 0 || input.pick > 3) return null
  const chosen = input.prior ?? input.pick
  return { chosen, correct: chosen === input.correctIndex, fresh: input.prior === null }
}
