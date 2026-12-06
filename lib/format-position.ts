/** Player-facing Portuguese ordinal; missing or invalid ranks are unclassified. */
export function formatPosition(position: number | null | undefined): string {
  return typeof position === 'number' && Number.isSafeInteger(position) && position > 0
    ? `${position}.º`
    : '—'
}
