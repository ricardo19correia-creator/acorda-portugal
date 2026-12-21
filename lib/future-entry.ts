export const FUTURE_CATEGORY = {
  slug: 'desafia-o-futuro',
  name: 'Desafia o Futuro',
  number: 20,
  href: '/jogar/futuro',
  image: '/images/categories/desafia-o-futuro.svg',
  subtitle: 'Previsões diárias · Ranking semanal',
} as const

export function isFutureCategory(value: string | null | undefined) {
  return value?.trim().toLowerCase() === FUTURE_CATEGORY.slug
}
