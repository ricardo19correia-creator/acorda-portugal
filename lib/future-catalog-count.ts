/** Prediction editions are not playable in this release. Do not count drafts. */
export async function getOpenFutureCount(_now: number): Promise<number> {
  return 0
}
