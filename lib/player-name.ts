export function getNameChangeCost(count: unknown): number {
  const changes = count === undefined || count === null ? 0 : count
  if (typeof changes !== 'number' || !Number.isSafeInteger(changes) || changes < 0) return Infinity
  const cost = 2500 * 2 ** changes
  return Number.isSafeInteger(cost) ? cost : Infinity
}

export function normalizePlayerName(value: string): string {
  return value.trim().replace(/\s+/gu, ' ')
}

export function validatePlayerName(value: string): string {
  const name = normalizePlayerName(value)
  if (!name || name.length > 24 || /[@\u0000-\u001F\u007F]/u.test(name)) {
    throw new Error('Escolhe um nome público entre 1 e 24 caracteres, sem email ou caracteres de controlo.')
  }
  return name
}

