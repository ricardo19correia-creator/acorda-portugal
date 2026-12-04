'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Gamepad2, Trophy, Calendar, MessageSquare } from 'lucide-react'
import { cn } from '@/lib/utils'
import { isMatchActiveFromRoute } from '@/lib/game-active-state'
import styles from './MobileBottomBar.module.css'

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

  // Navegação Principal Móvel Oficial: Início → Jogar → Ranking → Eventos → Comunidade
  const NAV_ITEMS = [
    { label: 'Início', href: '/', icon: Home },
    { label: 'Jogar', href: '/jogar', icon: Gamepad2 },
    { label: 'Ranking', href: '/rankings', icon: Trophy },
    { label: 'Eventos', href: '/eventos', icon: Calendar },
    { label: 'Comunidade', href: '/comunidade', icon: MessageSquare },
  ]

  return (
    <nav
      id="mobile-bottom-dock"
      aria-label="Navegação rápida móvel"
      className={styles.dock}
    >
      <div className={styles.frame}>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const isActive =
            item.href === '/'
              ? pathname === '/'
              : pathname === item.href ||
                (item.href !== '/' && pathname.startsWith(item.href))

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
