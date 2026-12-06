// The previous check ran every 10 seconds with a 12-second timeout. Keep the
// existing verification window bounded, while tolerating a brief network hiccup.
// Never grant a new or restored session without a successful server response.
export const SESSION_CHECK_INTERVAL_MS=10_000
export const SESSION_MAX_CONFIRMATION_AGE_MS=20_000
export const SESSION_OFFLINE_DEBOUNCE_MS=1_500
export function sessionConfirmationRemaining(confirmedAt:number,now=Date.now()) {
  if(!confirmedAt||now<confirmedAt)return 0
  return Math.max(0,SESSION_MAX_CONFIRMATION_AGE_MS-(now-confirmedAt))
}
export function sessionRetryDelay(failures:number) {
  return Math.min(5000,800*2**Math.max(0,Math.min(3,failures-1)))
}
