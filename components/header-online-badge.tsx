'use client'

import Link from 'next/link'
import { useLivePresence } from '@/hooks/use-live-presence'
import { cn } from '@/lib/utils'
import styles from './SiteHeader.module.css'

export function HeaderOnlineBadge({ className }: { className?: string }) {
  const { humanOnline, loading, unavailable } = useLivePresence()
  const onlineCount = humanOnline
  const known = !loading && !unavailable

  return (
    <Link
      href="/jogadores"
      title={known ? `${onlineCount} ${onlineCount === 1 ? 'jogador online' : 'jogadores online'} em Portugal — Clica para ver lista` : 'A verificar presença nacional'}
      aria-label={known ? `${onlineCount} jogadores online — ver lista` : 'Presença nacional a verificar'}
      className={cn(styles.online, styles.control, className)}
    >
      <span className={styles.signal} aria-hidden="true" />
      <span className={styles.onlineDetail}>
        <span className={styles.caption}>ONLINE</span>
        <span className={styles.onlineCount}>{known ? onlineCount : '—'}</span>
      </span>
    </Link>
  )
}

