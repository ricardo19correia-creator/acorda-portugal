'use client'

import Link from 'next/link'
import { useLivePresence } from '@/hooks/use-live-presence'
import { cn } from '@/lib/utils'
import styles from './SiteHeader.module.css'

export function HeaderOnlineBadge({ className }: { className?: string }) {
  const { humanOnline } = useLivePresence()
  const onlineCount = humanOnline

  return (
    <Link
      href="/jogadores"
      title={`${onlineCount} ${onlineCount === 1 ? 'jogador online' : 'jogadores online'} em Portugal — Clica para ver lista`}
      aria-label={`${onlineCount} jogadores online — ver lista`}
      className={cn(styles.online, styles.control, className)}
    >
      <span className={styles.signal} aria-hidden="true" />
      <span className={styles.onlineDetail}>
        <span className={styles.caption}>ONLINE</span>
        <span className={styles.onlineCount}>{onlineCount}</span>
      </span>
    </Link>
  )
}

