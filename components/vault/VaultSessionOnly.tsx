'use client'

import type { ReactNode } from 'react'
import { useAuth, type AuthState } from '@/components/auth-provider'

export function hasVaultSession({ authResolved, user }: Pick<AuthState, 'authResolved' | 'user'>) {
  return authResolved && Boolean(user && !user.isAnonymous)
}

export function VaultSessionOnly({ children }: { children: ReactNode }) {
  const auth = useAuth()
  return hasVaultSession(auth) ? <>{children}</> : null
}
