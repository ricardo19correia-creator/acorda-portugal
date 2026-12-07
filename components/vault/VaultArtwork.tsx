'use client'

import { cn } from '@/lib/utils'
import styles from './VaultCinema.module.css'

interface VaultArtworkProps {
  open?: boolean
  locks?: number
  compact?: boolean
  className?: string
}

const CLOSED = '/images/vault/tesouro-nacional-closed-v6.webp'
const OPEN = '/images/vault/tesouro-nacional-open-v6.webp'
const ICON = '/images/vault/tesouro-nacional-icon-v6.webp'

/** Matching rendered states of a single Portuguese armored safe. Its tiny lobby
 * icon is independent of the two larger ceremony textures. */
export function VaultArtwork({ open = false, locks = 0, compact = false, className }: VaultArtworkProps) {
  return (
    <div className={cn(styles.art, className)} data-open={open} data-locks={locks} data-vault-art="tesouro-v6" aria-hidden="true">
      {compact ? <img className={styles.vaultCompactImage} src={ICON} alt="" draggable={false} width={144} height={144} decoding="async"/> : <>
        <img className={styles.treasuryClosed} src={CLOSED} alt="" draggable={false} width={640} height={640} decoding="async" fetchPriority="high"/>
        <img className={styles.treasuryOpen} src={OPEN} alt="" draggable={false} width={640} height={640} decoding="async" fetchPriority="high"/>
        <span className={styles.treasurySeal} />
        <span className={styles.treasuryFlash} />
        <span className={styles.treasuryUnlocks}>{[1,2,3].map(n=><i key={n} data-unlocked={locks>=n}/>)}</span>
      </>}
    </div>
  )
}
