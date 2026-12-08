'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { installPresenterAudioUnlock } from '@/lib/presenter-audio'
import { GAME_PREFERENCES, GAME_PREFERENCES_EVENT, getGamePreference, type GamePreference } from '@/lib/game-preferences'

function subscribe(callback: () => void) {
  window.addEventListener(GAME_PREFERENCES_EVENT, callback)
  window.addEventListener('storage', callback)
  return () => {
    window.removeEventListener(GAME_PREFERENCES_EVENT, callback)
    window.removeEventListener('storage', callback)
  }
}

export function useGamePreference(name: GamePreference) {
  return useSyncExternalStore(subscribe, () => getGamePreference(name), () => GAME_PREFERENCES[name].fallback)
}

/** Applies a changed preference everywhere, including navigation/quiz/cofre. */
export function GamePreferenceSync() {
  useEffect(installPresenterAudioUnlock, [])
  useEffect(() => {
    const sync = () => {
      document.documentElement.toggleAttribute('data-ap-reduced-motion', getGamePreference('reducedMotion'))
      if (!getGamePreference('voices')) window.speechSynthesis?.cancel()
      if (!getGamePreference('haptics')) {
        try { navigator.vibrate?.(0) } catch {}
      }
    }
    sync()
    return subscribe(sync)
  }, [])
  return null
}
