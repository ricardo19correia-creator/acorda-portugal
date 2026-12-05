/** Device preferences, shared by settings, audio, haptics and visual effects. */
export const GAME_PREFERENCES = {
  sfx: { key: 'ap_sfx_enabled', fallback: true },
  voices: { key: 'ap_voices_enabled', fallback: true },
  haptics: { key: 'ap_haptics_enabled', fallback: true },
  reducedMotion: { key: 'ap_reduced_motion', fallback: false },
} as const

export type GamePreference = keyof typeof GAME_PREFERENCES
export const GAME_PREFERENCES_EVENT = 'ap_game_preferences_changed'

export function getGamePreference(name: GamePreference): boolean {
  const { key, fallback } = GAME_PREFERENCES[name]
  if (typeof window === 'undefined') return fallback
  try {
    const value = window.localStorage.getItem(key)
    return value === 'true' ? true : value === 'false' ? false : fallback
  } catch { return fallback }
}

export function setGamePreference(name: GamePreference, enabled: boolean): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.setItem(GAME_PREFERENCES[name].key, String(enabled))
    window.dispatchEvent(new Event(GAME_PREFERENCES_EVENT))
    return true
  } catch { return false }
}
