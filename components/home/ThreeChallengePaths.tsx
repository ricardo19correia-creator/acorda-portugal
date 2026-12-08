'use client'

import { ModeEmblem } from './ModeEmblem'
import { safeRandomUUID } from '@/lib/utils'
import styles from './Lobby.module.css'

const paths = [
  { title: 'Multiplayer', subtitle: '1V1', route: '/jogar/competitivo', icon: "duel" as const, style: styles.green, aria: 'Multiplayer 1v1' },
  { title: 'Modo Maluco', subtitle: 'HUMOR', route: '/jogar?cat=modo-maluco', icon: "humor" as const, style: styles.red, aria: 'Jogar modo maluco' },
  { title: 'Desafio Visual', subtitle: 'IMAGENS', route: '/jogar?cat=desafio-visual', icon: "vision" as const, style: styles.gold, aria: 'Jogar desafio visual' },
]

export function ThreeChallengePaths({ onStartGame }: { onStartGame: (route: string) => void }) {
  return (
    <section aria-label="Partidas de acesso rápido" className={styles.paths}>
      {paths.map(({ title, subtitle, route, icon, style, aria }) => (
        <button key={route} type="button" aria-label={aria} onClick={() => onStartGame(route.includes('?cat=') ? `${route}&gameType=normal&game=${safeRandomUUID()}` : route)} className={`${styles.tile} ${style}`}>
          <span aria-hidden="true" className={styles.tileSurface} />
          <ModeEmblem mode={icon} className={styles.tileIcon} />
          <span className={styles.tileLabel}>{title}</span>
          <span className={styles.tileSub}>{subtitle}</span>
        </button>
      ))}
    </section>
  )
}
