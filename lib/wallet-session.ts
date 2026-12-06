/** Session ownership for the private wallet. No device-wide balance is authoritative. */
export type WalletScope = Readonly<{ uid: string | null }>
export type WalletState = { scope: WalletScope; coins: number; loaded: boolean }

export function walletSessionUid(resolved: boolean, user: { uid: string; isAnonymous?: boolean } | null, firebaseUid: string | null): string | null {
  return resolved && user && !user.isAnonymous && user.uid === firebaseUid ? user.uid : null
}
export function walletView(scope: WalletScope, state: WalletState | null) {
  if (!scope.uid) return { coins: 0, loaded: true }
  return state?.scope === scope ? { coins: state.coins, loaded: state.loaded } : { coins: 0, loaded: false }
}
export function walletScopeIsCurrent(scope: WalletScope, currentScope: WalletScope, firebaseUid: string | null) {
  return Boolean(scope.uid && scope === currentScope && scope.uid === firebaseUid)
}
export function clearLegacyWalletCache(storage: Pick<Storage, 'removeItem'>) {
  try {
    storage.removeItem('user_coins')
    storage.removeItem('user_euros')
  } catch {}
}

// Cache is a temporary rendering aid, not an account transfer mechanism.
// Keep durable, UID-scoped pending match receipts and device preferences intact.
const PERSONAL_CACHE_KEYS = [
  'cached_uid', 'user_xp', 'user_level', 'user_streak', 'user_last_vault_opened_at',
  'user_display_name', 'user_district', 'user_city', 'user_represented_district', 'user_represented_city',
  'user_equipped_avatar', 'user_equipped_avatar_id', 'equipped_avatar_id', 'user_equipped_frame',
  'equipped_arena', 'equipped_arena_image', 'equipped_title', 'user_equipped_title', 'equipped_title_id',
  'equipped_taunt_id', 'equipped_emotes', 'equipped_taunts', 'user_inventory', 'user_inventory_taunts',
  'user_inventory_emotes', 'user_unlocked_items', 'user_consumables', 'user_claimed_achievements',
  'user_help5050', 'user_freezeTime', 'user_publicVote', 'user_is_founder',
  'ap_user_inventory_v3', 'ap_user_inventory', 'ap_equipped_items', 'daily_reward_last_date', 'daily_reward_day',
  'cached_profile_payload', 'ap_user_profile',
]
export function clearForeignAccountCache(storage: Pick<Storage, 'getItem' | 'removeItem'>, uid: string | null) {
  clearLegacyWalletCache(storage)
  try {
    if (uid && storage.getItem('cached_uid') === uid) return
    for (const key of PERSONAL_CACHE_KEYS) storage.removeItem(key)
  } catch {}
}
