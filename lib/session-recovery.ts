// The previous check ran every 10 seconds with a 12-second timeout. Keep the
// existing verification window bounded, while tolerating a brief network hiccup.
// Never grant a new or restored session without a successful server response.
export const SESSION_CHECK_INTERVAL_MS=10_000
export const SESSION_MAX_CONFIRMATION_AGE_MS=20_000
export const SESSION_OFFLINE_DEBOUNCE_MS=1_500
export const SESSION_NOTICE_DELAY_MS=3_000
export function sessionConfirmationRemaining(confirmedAt:number,now=Date.now()) {
  if(!confirmedAt||now<confirmedAt)return 0
  return Math.max(0,SESSION_MAX_CONFIRMATION_AGE_MS-(now-confirmedAt))
}
export function sessionRetryDelay(failures:number) {
  // Back off during sustained outages to avoid amplifying upstream load.
  const step = Math.min(8, Math.max(0, failures - 1))
  return Math.min(120_000, 800 * 2 ** step)
}

// Returning to the app with a freshly confirmed lease is not a reason to
// interrupt it or issue a second network request. A locked/stale lease must
// immediately try to recover.
export function shouldCheckSessionOnForeground(confirmedAt:number,locked:boolean,now=Date.now()) {
  return locked || sessionNextCheckDelay(confirmedAt,now) === 0
}

export function sessionNextCheckDelay(confirmedAt:number,now=Date.now()) {
  return Math.max(0,sessionConfirmationRemaining(confirmedAt,now) - (SESSION_MAX_CONFIRMATION_AGE_MS - SESSION_CHECK_INTERVAL_MS))
}

/** Suppress only background polling. It does not extend or confirm a lease. */
export function createVisibleSessionPoll(isVisible:()=>boolean, verify:()=>void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  function stop() {
    clearTimeout(timer)
    timer = undefined
  }
  return {
    stop,
    schedule(delay:number) {
      stop()
      if (!isVisible()) return
      timer=setTimeout(()=>{
        timer=undefined
        if(isVisible())verify()
      },delay)
    },
  }
}
