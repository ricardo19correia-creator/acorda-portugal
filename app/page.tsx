'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { SiteHeader } from '@/components/site-header'
import { useAuth } from '@/components/auth-provider'
import { AuthWallModal } from '@/components/auth-wall-modal'
import { logGameFlow } from '@/lib/game-session'
import { resetGlobalArenaState } from '@/lib/game-active-state'

// Módulos Oficiais do Menu Principal Vivo do Acorda Portugal
import { HomeHero } from '@/components/home/HomeHero'
import { PlayerStatusHud } from '@/components/home/PlayerStatusHud'
import { LobbyVaultObject } from '@/components/vault/LobbyVaultObject'
import { ThreeChallengePaths } from '@/components/home/ThreeChallengePaths'
import { SiteFooter } from '@/components/site-footer'
import styles from '@/components/home/Lobby.module.css'

export default function HomePage() {
  const router = useRouter()
  const { user, profile } = useAuth()
  const [authWallOpen, setAuthWallOpen] = useState(false)
  const [authWallTarget, setAuthWallTarget] = useState('/jogar')

  // Garantir que a Home nunca retém resíduos visuais de uma partida anterior
  useEffect(() => {
    resetGlobalArenaState()
  }, [])

  const handleStartGame = (gameRoute: string) => {
    logGameFlow('JOGAR_CLICK', {
      from: 'HomePage_MainMenu',
      route: gameRoute,
      hasUser: Boolean(user),
    })

    if (!user && gameRoute.startsWith('/jogar?cat=desafio-nacional')) {
      router.push('/jogar/treino')
      return
    }
    // Se o jogador não estiver autenticado e a ação exigir conta (jogar partidas, 1v1 ou aceder a perfil)
    if (!user && ((gameRoute.startsWith('/jogar') && !gameRoute.startsWith('/jogar/competitivo')) || gameRoute.startsWith('/perfil'))) {
      setAuthWallTarget(gameRoute)
      setAuthWallOpen(true)
      return
    }

    router.push(gameRoute)
  }

  const handleOpenAuth = () => {
    setAuthWallTarget('/jogar')
    setAuthWallOpen(true)
  }

  return (
    <div className={styles.home}>
      {/* Camada z-10 com transparência estrita para o GlobalBackgroundVideo (z:0) respirar */}
      <div className={styles.homeFrame}>
        {/* Barra Superior Global */}
        <SiteHeader />

        <main className={styles.lobby}>
          <PlayerStatusHud user={user} profile={profile} onOpenAuth={handleOpenAuth} />
          <HomeHero onStartGame={handleStartGame} isAuthenticated={Boolean(user)}>
            <LobbyVaultObject onOpenAuth={handleOpenAuth} isAuthenticated={Boolean(user)} />
          </HomeHero>
          <ThreeChallengePaths onStartGame={handleStartGame} />
        </main>
        <SiteFooter />
      </div>

      {/* 🔒 Modal de Bloqueio de Convidado / Login Obrigatório */}
      <AuthWallModal
        isOpen={authWallOpen}
        onClose={() => setAuthWallOpen(false)}
        targetUrl={authWallTarget}
      />
    </div>
  )
}