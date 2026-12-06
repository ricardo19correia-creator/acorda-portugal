'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/components/auth-provider'
import type { AchievementStatus } from '@/lib/achievement-progress'

export function useAchievements(enabled = true) {
  const { user, profile, authResolved } = useAuth()
  const uid = user && !user.isAnonymous ? user.uid : undefined
  const [snapshot, setSnapshot] = useState<{ uid: string; achievements: AchievementStatus[] } | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const active = useRef<string | undefined>(uid)
  active.current = uid
  const sequence = useRef(0)
  const claimLock = useRef(false)
  const load = useCallback(async (achievementId?: string) => {
    if (!user || user.isAnonymous || !enabled || (!achievementId && claimLock.current)) return
    const account = user.uid
    const requestId = ++sequence.current
    try {
      const token = await user.getIdToken()
      if (active.current !== account) return
      const response = await fetch('/api/achievements', {
        method: achievementId ? 'POST' : 'GET', cache: 'no-store',
        headers: { Authorization: 'Bearer ' + token, ...(achievementId ? { 'Content-Type': 'application/json' } : {}) },
        ...(achievementId ? { body: JSON.stringify({ achievementId }) } : {}),
      })
      const data = await response.json()
      if (!response.ok || !data.success || !Array.isArray(data.achievements)) throw new Error(data.error || 'Não foi possível confirmar o progresso.')
      if (active.current !== account) return
      if (requestId === sequence.current) {
        setSnapshot({ uid: account, achievements: data.achievements })
        setError('')
      }
      return data as { achievements: AchievementStatus[]; coins: number; alreadyClaimed: boolean }
    } catch (e) {
      if (active.current === account && requestId === sequence.current) setError(e instanceof Error ? e.message : 'Erro de ligação.')
      if (achievementId) throw e
    }
  }, [user, enabled])
  useEffect(() => { setError(''); setPending(null); claimLock.current = false; sequence.current++ }, [uid])
  // A fresh confirmed server snapshot on account, match/stat update, focus and
  // periodically (ranking positions can change without writes to this player's profile).
  useEffect(() => {
    if (!enabled || !uid || !authResolved) return
    const refresh = () => { if (!claimLock.current && document.visibilityState !== 'hidden') void load() }
    const timer = setTimeout(refresh, 180)
    const periodic = setInterval(refresh, 90000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearTimeout(timer); clearInterval(periodic); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [uid, enabled, authResolved, profile?.xp, profile?.coins, profile?.gamesPlayed, profile?.questionsAnswered, profile?.correctAnswers, profile?.bestStreak, profile?.wins1v1, load])
  const claim = useCallback(async (id: string) => {
    if (!uid || claimLock.current) return
    claimLock.current = true
    setPending(id)
    try { return await load(id) }
    finally { if (active.current === uid) { claimLock.current = false; setPending(null) } }
  }, [uid, load])
  const achievements = snapshot && snapshot.uid === uid ? snapshot.achievements : []
  return { achievements, error, loading: enabled && (!authResolved || (!!uid && !error && snapshot?.uid !== uid)), pending, claim, refresh: () => load(), signedIn: !!uid && authResolved, authResolved }
}
