export const FUTURE_CATEGORY = {
  slug: 'desafia-o-futuro',
  name: 'Desafia o Futuro',
  href: '/eventos#desafia-o-futuro',
  image: '/images/categories/desafia-o-futuro.svg',
  subtitle: 'Previsões sobre acontecimentos reais · Brevemente',
} as const

export function isFutureCategory(value: string | null | undefined) {
  return ['desafia-o-futuro','desafio-futuro','futuro'].includes(value?.trim().toLowerCase() || '')
}
