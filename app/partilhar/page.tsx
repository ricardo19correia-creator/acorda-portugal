'use client'

import Link from 'next/link'
import { ProgressSharePanel } from '@/components/progress-share-panel'
import styles from '@/components/progress-share-panel.module.css'

/** Guest handoff for Android WebViews that do not support Web Share. Signed
 * player snapshots instead use the verified /progresso/[token] page. */
export default function SharePage() {
  return <main className={styles.standalone}>
    <ProgressSharePanel progress={null} browserPage/>
    <Link href="/rankings" className={styles.return}>Voltar ao Hall da Glória</Link>
  </main>
}
