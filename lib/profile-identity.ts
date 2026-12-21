import { auth } from '@/lib/firebase'
import { validatePlayerName } from '@/lib/player-name'
export { getNameChangeCost, normalizePlayerName, validatePlayerName } from '@/lib/player-name'

export async function savePlayerIdentity(input: { uid: string; displayName?: string; avatarId?: string; expectedNameChangeCost?: number }) {
  const user = auth.currentUser
  if (!user || user.uid !== input.uid) throw new Error('Sessão expirada. Volta a iniciar sessão.')
  const name = input.displayName === undefined ? undefined : validatePlayerName(input.displayName)
  const token = await user.getIdToken()
  if (auth.currentUser?.uid !== input.uid) throw new Error('A sessão mudou. Tenta novamente.')
  const response = await fetch('/api/account/identity', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ displayName: name, avatarId: input.avatarId, expectedNameChangeCost: input.expectedNameChangeCost }),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result?.ok) throw new Error(result?.error || 'Não foi possível guardar. Confirma a ligação e tenta novamente.')
  if (auth.currentUser?.uid !== input.uid) throw new Error('A sessão mudou. Tenta novamente.')
  return result.identity as { displayName: string; photoURL: string; avatarId: string; nameChangeCount: number; nameChangeCost: number }
}
