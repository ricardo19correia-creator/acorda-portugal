'use client'

import { useAuth } from '@/components/auth-provider'
import { useLivePresence } from '@/hooks/use-live-presence'
import { presenceManager } from '@/lib/real-presence'
import { SiteHeader } from '@/components/site-header'
import { PresenceDashboard } from '@/components/presence/PresenceDashboard'
import { OnlineAiRivals } from '@/components/presence/OnlineAiRivals'
import styles from '@/components/presence/PresenceDashboard.module.css'

export default function JogadoresPage() {
  const { user } = useAuth()
  const state = useLivePresence()

  return (
    <div className={styles.page}>
      <SiteHeader/>
      <main className={styles.main}>
        <PresenceDashboard state={state} currentUid={user?.uid} onRefresh={() => presenceManager.refresh()}/>
        <OnlineAiRivals/>
      </main>
    </div>
  )
}
