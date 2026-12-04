'use client'

import { Swords, Calendar, Trophy } from 'lucide-react'
import styles from './Lobby.module.css'

const paths = [
  { title: 'Multiplayer', subtitle: '1V1', route: '/jogar/duelo', icon: Swords, style: styles.green, aria: 'Multiplayer 1v1' },
  { title: 'Eventos', subtitle: 'DESAFIOS', route: '/eventos', icon: Calendar, style: styles.red, aria: 'Eventos' },
  { title: 'Ranking', subtitle: 'NACIONAL', route: '/rankings', icon: Trophy, style: styles.gold, aria: 'Ranking nacional' },
]

export function ThreeChallengePaths({ onStartGame }: { onStartGame: (route: string) => void }) {
  return (
    <section aria-label="Escolhe o teu desafio" className={styles.paths}>
      {paths.map(({ title, subtitle, route, icon: Icon, style, aria }) => (
        <button key={route} type="button" aria-label={aria} onClick={() => onStartGame(route)} className={`${styles.tile} ${style}`}>
          <span aria-hidden="true" className={styles.tileSurface} />
          <Icon aria-hidden="true" className={styles.tileIcon} />
          <span className={styles.tileLabel}>{title}</span>
          <span className={styles.tileSub}>{subtitle}</span>
        </button>
      ))}
    </section>
  )
}
