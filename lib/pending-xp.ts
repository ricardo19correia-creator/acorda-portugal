'use client'
import { auth } from '@/lib/firebase'

type RewardRoute = '/api/quiz/complete' | '/api/duel/claim' | '/api/events/record-match'
type PendingReward = { uid: string; route: RewardRoute; id: string; body: Record<string, unknown> }
const prefix = 'xp_pending_v1:'
const inFlight = new Map<string, Promise<any>>()
const keyOf = (item: PendingReward) => prefix + encodeURIComponent(item.uid) + ':' + encodeURIComponent(item.id)

function submit(item: PendingReward): Promise<any> {
  const key = keyOf(item)
  const existing = inFlight.get(key)
  if (existing) return existing
  const work = (async () => {
    const user = auth.currentUser
    if (!user || user.uid !== item.uid) throw new Error('Sessão alterada.')
    const token = await user.getIdToken()
    if (auth.currentUser?.uid !== item.uid) throw new Error('Sessão alterada.')
    const response = await fetch(item.route, {
      method: 'POST', headers: {'Content-Type':'application/json', Authorization: 'Bearer ' + token},
      body: JSON.stringify(item.body), signal: AbortSignal.timeout(20000), cache: 'no-store',
    })
    let data = await response.json()
    if (item.route === '/api/events/record-match' && item.body.eventId !== 'coroa-de-portugal-2026' && data.success === false && data.eventEnded === true) {
      // The event cannot accept points anymore. Preserve global XP for the
      // completed questions by submitting the SAME receipt ID to normal mode.
      const normalBody = {...item.body, gameId:item.id, matchType:'solo_quiz', gameType:'normal'}
      const normal = {...item, route:'/api/quiz/complete' as const, body:normalBody}
      try { localStorage.setItem(key,JSON.stringify(normal)) } catch {}
      const fallback = await fetch(normal.route,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(normalBody),signal:AbortSignal.timeout(20000),cache:'no-store'})
      const recorded = await fallback.json()
      if (!fallback.ok || recorded.success !== true) throw new Error(recorded.error || 'XP por sincronizar.')
      data = {success:true,...recorded.data,eventPointsAdded:0,eventEnded:true}
      try { localStorage.removeItem(key) } catch {}
      return data
    }
    if (response.status === 409 && data.code === 'REPEATED_QUIZ_RECEIPT') {
      try { localStorage.removeItem(key) } catch {}
      throw new Error(data.error || 'Esta partida já foi recompensada.')
    }
    if (!response.ok || data.success !== true) throw new Error(data.error || data.message || 'Recompensa por sincronizar.')
    try { localStorage.removeItem(key) } catch {}
    return data
  })().finally(() => inFlight.delete(key))
  inFlight.set(key, work)
  return work
}

/** Persist the original match ID and answers before sending. If the response is
 * lost, a retry uses the same ID; the server's receipt prevents double credits. */
export function submitXpReward(uid: string, route: RewardRoute, id: string, body: Record<string, unknown>) {
  const item: PendingReward = {uid,route,id,body}
  if (auth.currentUser?.uid !== uid) return Promise.reject(new Error('Sessão inválida.'))
  try { localStorage.setItem(keyOf(item), JSON.stringify(item)) } catch {}
  return submit(item)
}

export async function retryPendingXp(uid: string) {
  if (!uid || auth.currentUser?.uid !== uid) return
  const userPrefix = prefix + encodeURIComponent(uid) + ':'
  let keys: string[] = []
  try { keys = Object.keys(localStorage).filter(key => key.startsWith(userPrefix)) } catch { return }
  for (const key of keys) {
    if (auth.currentUser?.uid !== uid) return
    try {
      const item: PendingReward = JSON.parse(localStorage.getItem(key) || 'null')
      if (!item || item.uid !== uid || !['/api/quiz/complete','/api/duel/claim','/api/events/record-match'].includes(item.route)) continue
      await submit(item)
    } catch { /* Leave pending. Retry on reconnect, next login, or timer. */ }
  }
}
