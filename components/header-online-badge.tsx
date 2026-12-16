'use client'

import Link from 'next/link'
import { useOnlineAiRivals } from '@/hooks/use-online-ai-rivals'
import { useLivePresence } from '@/hooks/use-live-presence'
import { cn } from '@/lib/utils'
import styles from './SiteHeader.module.css'

export function HeaderOnlineBadge({ className }: { className?: string }) {
  const { humanOnline, loading, unavailable } = useLivePresence()
  const rivals=useOnlineAiRivals()
  const onlineCount=humanOnline+(rivals?.length??0)
  const label=rivals!==null?onlineCount+' online, inclui IA':onlineCount+' jogadores online'
  const known = !loading && !unavailable

  return (
    <Link
      href="/jogadores"
      title={known ? `${label} — Clica para ver lista` : 'A verificar presença nacional'}
      aria-label={known ? `${label} — ver lista` : 'Presença nacional a verificar'}
      className={cn(styles.online, styles.control, className)}
    >
      <span className={styles.signal} aria-hidden="true" />
      <span className={styles.onlineDetail}>
        <span className={styles.caption}>ONLINE</span>
        {rivals!==null&&<span className={styles.caption}>INCLUI IA</span>}
        <span className={styles.onlineCount}>{known ? onlineCount : '—'}</span>
      </span>
    </Link>
  )
}

