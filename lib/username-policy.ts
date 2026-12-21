/** The public player name is requested once at signup; subsequent changes have a game-credit cost. */
export const USERNAME_RENAME_COST = 1000
export const USERNAME_INITIAL_COST = 0

export type UsernameErrorCode = 'invalid' | 'taken' | 'balance' | 'confirm' | 'inactive' | 'unavailable' | 'profile'
export class UsernamePolicyError extends Error {
  constructor(public readonly reason: UsernameErrorCode, message: string) { super(message) }
}

// Match existing display names without rewriting or restricting legacy spellings.
export function usernameKey(raw: unknown): string {
  return typeof raw === 'string'
    ? raw.normalize('NFKC').trim().replace(/\s+/gu, ' ').normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-PT')
    : ''
}

export function parseUsername(raw: unknown) {
  // Reject invisible format/control characters rather than quietly hiding them.
  if (typeof raw !== 'string' || /[\p{Cc}\p{Cf}]/u.test(raw)) {
    throw new UsernamePolicyError('invalid', 'Escolhe um nome de utilizador válido.')
  }
  const name = raw.normalize('NFKC').trim().replace(/\s+/gu, ' ')
  if (Array.from(name).length < 1 || Array.from(name).length > 24 ||
      !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.-]*$/u.test(name)) {
    throw new UsernamePolicyError('invalid', 'Usa até 24 caracteres: letras, números, espaços, pontos, hífen ou traço baixo.')
  }
  const key = usernameKey(name)
  if(key==='novo jogador') throw new UsernamePolicyError('invalid','Escolhe outro nome de utilizador.')
  return { name, key }
}

export function planUsernameWrite(input: {
  uid: string
  proposed: unknown
  /** Server-side evidence: account has chosen a first name or predates the new signup flow. */
  hasPriorName: boolean
  currentName?: string
  /** Authoritative registry owner, never supplied by the browser. */
  reservedBy?: string
  balance: number
  confirmCost?: number
}) {
  const { name, key } = parseUsername(input.proposed)
  const balance = Number.isFinite(input.balance) ? Math.max(0, Math.floor(input.balance)) : 0
  if (input.hasPriorName && usernameKey(input.currentName) === key) return { name: input.currentName || name, key, charge: 0, balance, unchanged: true }
  if (input.reservedBy && input.reservedBy !== input.uid) {
    throw new UsernamePolicyError('taken', 'Esse nome de utilizador já está ocupado. Escolhe outro.')
  }
  const charge = input.hasPriorName ? USERNAME_RENAME_COST : USERNAME_INITIAL_COST
  if (charge && input.confirmCost !== charge) {
    throw new UsernamePolicyError('confirm', 'Confirma o preço antes de alterares o teu nome de utilizador.')
  }
  if (balance < charge) throw new UsernamePolicyError('balance', 'Não tens acordas suficientes para alterar o nome.')
  return { name, key, charge, balance: balance - charge, unchanged: false }
}
