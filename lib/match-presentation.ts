/** Timing is presentation-only: score and elapsed time are captured at selection. */
export const MATCH_LOCK_MS = 1650
export const MATCH_CORRECT_HOLD_MS = 2070
export const MATCH_WRONG_HOLD_MS = 2100
// Multiplayer's next question clock begins at the accepted transaction, not during the reveal.
export const DUEL_REVEAL_HOLD_MS = 1800
export const MATCH_BED = '/audio/match/pulso-nacao-v2.wav'
export const MATCH_THEME_NAME = 'Pulso da Nação'
export const MATCH_CUES = {
  lock: '/audio/match/selo-v2.wav', correct: '/audio/match/vitoria-v2.wav',
  wrong: '/audio/match/queda-v2.wav', timeout: '/audio/match/tempo-v2.wav',
} as const
export type MatchCue = keyof typeof MATCH_CUES
export type MatchMusicStage = 'thinking' | 'urgent' | 'locking' | 'revealed' | 'quiet'
export const matchMusicScale = (stage: MatchMusicStage | null) =>
  stage === 'quiet' ? 0 : stage === 'locking' ? .08 : stage === 'revealed' ? .18 : stage === 'urgent' ? .78 : stage === 'thinking' ? .58 : .82
