// Only the classic solo match is public. Do not widen this to events, territories,
// multiplayer or arbitrary category/arena parameters.
export const GUEST_TRIAL_PATH = '/jogar?gameType=normal&cat=desafio-nacional&trial=1'

export function isGuestTrial(params: Pick<URLSearchParams, 'get' | 'getAll' | 'keys'>): boolean {
  const keys = new Set(['gameType', 'cat', 'trial', 'game'])
  return [...params.keys()].every(key => keys.has(key) && params.getAll(key).length === 1)
    && params.get('gameType') === 'normal'
    && params.get('cat') === 'desafio-nacional'
    && params.get('trial') === '1'
}

export function guestTrialUrl(gameId: string): string {
  return GUEST_TRIAL_PATH + '&game=' + encodeURIComponent(gameId)
}
