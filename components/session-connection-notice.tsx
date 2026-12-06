'use client'

import { useEffect, useState } from 'react'
import { SESSION_NOTICE_DELAY_MS } from '@/lib/session-recovery'
import styles from './session-connection-notice.module.css'

export type SessionGate = 'checking' | 'unavailable' | null

// The provider still enforces the real server lease. This notice is only
// presentation: a short check never draws an overlay or steals focus.
export function SessionConnectionNotice({ gate, onRetry, onLogout }: {
  gate: SessionGate
  onRetry: () => void
  onLogout: () => void
}) {
  const blocked = gate !== null
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const updateVisibility = () => {
      clearTimeout(timer)
      setVisible(false)
      if (blocked && document.visibilityState === 'visible') {
        timer = setTimeout(() => setVisible(true), SESSION_NOTICE_DELAY_MS)
      }
    }
    updateVisibility()
    document.addEventListener('visibilitychange', updateVisibility)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', updateVisibility)
    }
  }, [blocked])

  if (!blocked || !visible) return null

  return (
    <aside className={styles.notice} data-session-connection-notice="quiet-v1">
      <div className={styles.message} role="status" aria-live="polite">
        <span className={styles.indicator} aria-hidden="true" />
        <div>
          <strong>{gate === 'unavailable' ? 'Ligação temporariamente indisponível' : 'A confirmar a ligação'}</strong>
          <p>O jogo tenta recuperar automaticamente. Não precisas de sair da conta.</p>
        </div>
      </div>
      <div className={styles.actions}>
        {gate === 'unavailable' && <button className={styles.retry} onClick={onRetry}>Tentar novamente</button>}
        <button className={styles.logout} onClick={onLogout}>Terminar sessão</button>
      </div>
    </aside>
  )
}
