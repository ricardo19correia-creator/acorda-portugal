'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Gamepad2, Trophy, Calendar, MessageSquare } from 'lucide-react'
import { cn } from '@/lib/utils'
import { isMatchActiveFromRoute } from '@/lib/game-active-state'
import { MAIN_NAVIGATION, currentMainSection, hasStandalonePlayNavigation } from '@/lib/main-navigation'
import styles from './MobileBottomBar.module.css'

const ICONS = { home: Home, play: Gamepad2, ranking: Trophy, events: Calendar, community: MessageSquare }

export function MobileBottomBar() {
  const pathname = usePathname()

  // Verificar se está em jogo ativo/arena para esconder a barra apenas durante a partida
  const [isInArena, setIsInArena] = useState(false)

  useEffect(() => {
    const checkArena = () => {
      try {
        if (typeof window === 'undefined') return
        const currentPath = window.location.pathname
        const currentSearch = window.location.search

        // Verificar rigorosamente se está numa partida ativa (/jogar?cat=... ou /jogar/duelo?id=...)
        const isMatch = isMatchActiveFromRoute(currentPath, currentSearch)
        if (!isMatch) {
          if (document.documentElement.classList.contains('ap-arena-match')) {
            document.documentElement.classList.remove('ap-arena-match')
          }
          setIsInArena(false)
          return
        }

        setIsInArena(true)
      } catch {
        setIsInArena(false)
      }
    }

    checkArena()
    const interval = setInterval(checkArena, 200)
    window.addEventListener('popstate', checkArena)
    window.addEventListener('hashchange', checkArena)
    window.addEventListener('ap_route_change', checkArena)
    window.addEventListener('ap_match_state_change', checkArena)

    return () => {
      clearInterval(interval)
      window.removeEventListener('popstate', checkArena)
      window.removeEventListener('hashchange', checkArena)
      window.removeEventListener('ap_route_change', checkArena)
      window.removeEventListener('ap_match_state_change', checkArena)
    }
  }, [pathname])

  if (isInArena) {
    return null
  }

  const activeSection = currentMainSection(pathname)

  return (
    <nav
      id="mobile-bottom-dock"
      aria-label="Navegação principal do jogo"
      data-desktop-lobby={hasStandalonePlayNavigation(pathname) ? 'true' : undefined}
      className={styles.dock}
    >
      <div className={styles.frame}>
        {MAIN_NAVIGATION.map((item) => {
          const Icon = ICONS[item.id]
          const isActive = activeSection === item.id

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(styles.tab, isActive && styles.active)}
            >
              <Icon className={styles.icon} aria-hidden="true" />
              <span className={styles.label}>{item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
