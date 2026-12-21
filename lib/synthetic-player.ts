/** Identity markers only: never classify a player by a display name or avatar. */
export function isSyntheticPlayer(
  uid: unknown,
  flags: { isNpc?: unknown; isBot?: unknown; playerType?: unknown; kind?: unknown } = {},
): boolean {
  return (typeof uid === 'string' && /^(bot|npc|ghost|virtual)_/i.test(uid)) ||
    Boolean(flags.isNpc || flags.isBot) ||
    Boolean(flags.playerType && flags.playerType !== 'human') || flags.kind === 'virtual'
}
