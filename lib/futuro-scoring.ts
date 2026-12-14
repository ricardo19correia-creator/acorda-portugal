// FUTURO: proper scoring rule, independent of XP and acordas.
export const FUTURO_ID = 'futuro-01'
export const FUTURO_CATEGORIES = ['Economia','Futebol','Ciência','Tecnologia','Sociedade','Ambiente'] as const
export function validProbability(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100
}
export function futurePoints(probability: number, outcome: boolean): number {
  if (!validProbability(probability) || typeof outcome !== 'boolean') throw new Error('Previsão inválida.')
  return Math.round(10000 - (probability - (outcome ? 100 : 0)) ** 2) / 100
}
export function canForecast(closesAt: number, outcome: boolean | null, now: number): boolean {
  return Number.isFinite(closesAt) && now < closesAt && outcome === null
}
