export const CLOSED_TEST_COLLECTION = 'closedTestApplicants'
export const CLOSED_TEST_CONSENT_VERSION = 'android-closed-test-v1'
export const CLOSED_TEST_STATES = ['pending', 'invited', 'opted_in', 'completed'] as const
export type ClosedTestState = typeof CLOSED_TEST_STATES[number]

export type ClosedTestApplicant = {
  id: string
  email: string
  status: ClosedTestState
  createdAt: string
  updatedAt: string
}

export function normalizeTesterEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  if (email.length > 254 || !/^[a-z0-9][a-z0-9._%+-]{0,63}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(email)) return null
  if (email.includes('..') || email.split('@')[0].endsWith('.')) return null
  return email
}

export function isClosedTestState(value: unknown): value is ClosedTestState {
  return typeof value === 'string' && CLOSED_TEST_STATES.some(state => state === value)
}
