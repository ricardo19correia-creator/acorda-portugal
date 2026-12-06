/** Timing is presentation-only: score and elapsed time are captured at selection. */
export const MATCH_LOCK_MS = 1300
export const MATCH_CORRECT_HOLD_MS = 1750
export const MATCH_WRONG_HOLD_MS = 1800
// Multiplayer's next question clock begins at the accepted transaction, not during the reveal.
export const DUEL_REVEAL_HOLD_MS = 1200
export const MATCH_BED = '/audio/match/tensao-v1.wav'
export const MATCH_CUES = {
  lock: '/audio/match/bloqueio-v1.wav', correct: '/audio/match/acerto-v1.wav',
  wrong: '/audio/match/erro-v1.wav', timeout: '/audio/match/tempo-v1.wav',
} as const
export type MatchCue = keyof typeof MATCH_CUES
export type MatchMusicStage = 'thinking' | 'urgent' | 'locking' | 'revealed' | 'quiet'
export const matchMusicScale = (stage: MatchMusicStage | null) =>
  stage === 'quiet' ? 0 : stage === 'locking' ? .19 : stage === 'revealed' ? .24 : stage === 'urgent' ? .78 : stage === 'thinking' ? .59 : 1
