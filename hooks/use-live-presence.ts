'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/components/auth-provider'
import {
  type RealCommunityState,
  presenceManager,
} from '@/lib/real-presence'

export function useLivePresence(): RealCommunityState {
  const { user } = useAuth()
  const [state, setState] = useState<RealCommunityState>(() => presenceManager.getState())

  useEffect(() => {
    presenceManager.updateCurrentUid(user?.uid)
    const unsubscribe = presenceManager.subscribe((newState) => {
      setState(newState)
    }, user?.uid)

    return unsubscribe
  }, [user?.uid])

  return state
}


/** One app-lifetime subscription. Headers and pages are only consumers. */
export function LivePresenceRoot() {
  const { user, authResolved } = useAuth()
  useEffect(() => {
    if (!authResolved) return
    return presenceManager.subscribe(() => {}, user?.uid)
  }, [authResolved, user?.uid])
  return null
}
