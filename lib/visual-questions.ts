/** The visual game uses only curated, versioned media with canonical answer IDs.
 * Keep these IDs and image paths stable: completed offline matches are validated server-side.
 */
import type { Question } from '@/src/types/quiz'
import rawPhotos from '@/lib/data/visual-photos.json'

type VisualPhoto = { id: string; subcategory: string; answer: string; image: string; sourceUrl: string; difficulty?: Question['difficulty']; alternatives?: string[]; prompt?: string; verifiedAt?: string }
const photos = rawPhotos as VisualPhoto[]

export const VISUAL_CATEGORY = 'desafio-visual'
export const VISUAL_SUBTHEMES = ['que-lugar-e-este', 'bandeiras', 'gastronomia-visual', 'monumentos-visual', 'onde-fica-visual', 'imagens-animais'] as const
export const DISTRICTS = ['Aveiro','Beja','Braga','Bragança','Castelo Branco','Coimbra','Évora','Faro','Guarda','Leiria','Lisboa','Portalegre','Porto','Santarém','Setúbal','Viana do Castelo','Vila Real','Viseu']
export const ISLANDS = ['Ilha das Flores','Ilha do Corvo','Ilha Terceira','Ilha da Graciosa','Ilha de São Jorge','Ilha do Pico','Ilha do Faial','Ilha de Santa Maria','Ilha de São Miguel']
export const DIAGRAM_COUNT = 24

export function isVisualCategory(category?: string | null): boolean {
  return String(category || '').trim().toLowerCase().replace(/\s+/g, '-') === VISUAL_CATEGORY
}

export function isPlayableVisualQuestion(q: { category?: string; image?: string }): boolean {
  return isVisualCategory(q.category) && typeof q.image === 'string' &&
    /^\/visual\/(?:apv-\d{3}\.webp|diagram\/v1-(?:district|island)-\d{2})$/.test(q.image)
}

export function visualRandom(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

export function visualShuffle<T>(items: readonly T[], seed: number): T[] {
  const shuffled = [...items]
  const random = visualRandom(seed)
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled
}

export function diagramId(kind: string, index: number) {
  return `v1-${kind}-${String(index + 1).padStart(2, '0')}`
}

export function countChallenge(index: number) {
  const target = 4 + index % 9
  const shape = (['estrela', 'círculo', 'triângulo'] as const)[Math.floor(index / 8)]
  return { target, shape, cells: visualShuffle(Array.from({ length: 20 }, (_, i) => i < target ? 0 : 1 + i % 2), 8733 + index * 19) }
}

export function oddChallenge(index: number) {
  const rand = visualRandom(65701 + index * 73)
  return { odd: (index * 3 + 1) % 4, changed: Math.floor(rand() * 6), pattern: Array.from({ length: 6 }, () => Math.floor(rand() * 4)) }
}

export function sequenceChallenge(index: number) {
  const start = index % 4
  const clockwise = Math.floor(index / 4) % 2 === 0
  const turn = clockwise ? 1 : -1
  const directions = Array.from({ length: 4 }, (_, n) => (start + turn * n + 4) % 4)
  const choices = visualShuffle([0,1,2,3], 567 + index * 77)
  return { directions, choices, answer: choices.indexOf(directions[3]) + 1, shape: Math.floor(index / 8) }
}

function question(id: string, subcategory: string, prompt: string, answer: string, alternatives: string[], image: string, seed: number, source: string, difficulty: Question['difficulty'] = 2, verifiedAt = '2026-12-06'): Question {
  const options = visualShuffle([answer, ...visualShuffle([...new Set(alternatives.filter(a => a !== answer))], seed).slice(0, 3)], seed + 175) as Question['options']
  return { id: `ap-visual-${id}`, category: VISUAL_CATEGORY, subcategory, question: prompt, options, correctAnswer: options.indexOf(answer), difficulty, explanation: `Resposta correta: ${answer}.`, image, type: 'visual', source, verifiedAt, active: true, version: 1, status: 'published' }
}

const prompts: Record<string, string> = {
  'monumentos-visual': 'Que monumento é este?',
  'que-lugar-e-este': 'Que lugar é este?',
  'gastronomia-visual': 'Que especialidade é esta?',
  'imagens-animais': 'Que animal é este?',
  'bandeiras': 'De que país é esta bandeira?',
}

// Keep the original answer order stable for matches begun before the expansion.
const originalPhotos = photos.filter(photo => Number(photo.id.split('-').pop()) <= 94)
const photoQuestions = photos.map((photo, index) => question(
  photo.id, photo.subcategory, photo.prompt || prompts[photo.subcategory], photo.answer,
  photo.alternatives || originalPhotos.filter(p => p.subcategory === photo.subcategory).map(p => p.answer),
  photo.image, 1000 + index * 17, photo.sourceUrl, photo.difficulty, photo.verifiedAt,
))

const mapQuestions = [
  ...DISTRICTS.map((name, i) => question(diagramId('district', i), 'onde-fica-visual', 'Que distrito está em destaque?', name, DISTRICTS, `/visual/diagram/${diagramId('district', i)}`, 700 + i * 19, 'DGT — CAOP 2025 (CC BY 4.0)')),
  ...ISLANDS.map((name, i) => question(diagramId('island', i), 'onde-fica-visual', 'Que ilha dos Açores está em destaque?', name, ISLANDS, `/visual/diagram/${diagramId('island', i)}`, 900 + i * 19, 'DGT — CAOP 2025 (CC BY 4.0)')),
]

const observationQuestions = Array.from({ length: DIAGRAM_COUNT }, (_, i) => {
  const { target, shape } = countChallenge(i)
  const prompt = { estrela: 'Quantas estrelas vês?', círculo: 'Quantos círculos vês?', triângulo: 'Quantos triângulos vês?' }[shape]
  return question(diagramId('count', i), 'encontra-detalhe', prompt, String(target), [target - 2, target - 1, target + 1, target + 2].map(String), `/visual/diagram/${diagramId('count', i)}`, 4744 + i * 31, 'Ilustração original Acorda Portugal')
})
const panelOptions = ['Painel 1', 'Painel 2', 'Painel 3', 'Painel 4']
const oddQuestions = Array.from({ length: DIAGRAM_COUNT }, (_, i) => question(diagramId('odd', i), 'encontra-detalhe', 'Qual dos quatro painéis é diferente?', panelOptions[oddChallenge(i).odd], panelOptions, `/visual/diagram/${diagramId('odd', i)}`, 8000 + i * 31, 'Ilustração original Acorda Portugal'))
const sequenceQuestions = Array.from({ length: DIAGRAM_COUNT }, (_, i) => question(diagramId('sequence', i), 'desafio-visual-maluco', 'Qual é a próxima imagem da sequência?', panelOptions[sequenceChallenge(i).answer - 1], panelOptions, `/visual/diagram/${diagramId('sequence', i)}`, 9000 + i * 31, 'Ilustração original Acorda Portugal'))

// Retired IDs remain resolvable for in-flight matches, never for new rounds.
export const RETIRED_VISUAL_QUESTIONS: Question[] = [...observationQuestions, ...oddQuestions, ...sequenceQuestions]
export const VISUAL_QUESTIONS: Question[] = [...photoQuestions, ...mapQuestions]

/** Old deep links always stay in the visual mode rather than silently switching to text trivia. */
export function visualQuestionPool(subcategory?: string | null, pool: Question[] = VISUAL_QUESTIONS): Question[] {
  const valid = pool.filter(isPlayableVisualQuestion)
  const complete = valid.length ? valid : VISUAL_QUESTIONS
  const selected = complete.filter(q => q.subcategory === subcategory)
  return selected.length ? selected : complete
}
