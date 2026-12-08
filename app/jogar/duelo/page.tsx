'use client'

import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { DuelArena } from '@/components/duel-arena'
import { DuelMatchmakingModal } from '@/components/duel-matchmaking-modal'
import { SiteHeader } from '@/components/site-header'
import { LoadingQuiz } from '@/components/quiz/loading-quiz'
import Link from 'next/link'
import { Swords, Sparkles, Lock } from 'lucide-react'
import { useAuth } from '@/components/auth-provider'
import { auth } from '@/lib/firebase'
import { AuthWallView } from '@/components/auth-wall-modal'
import { getArenaById, getDefaultArena, type ArenaDefinition } from '@/src/data/shopArenas'
import { getArenaDuelBackground } from '@/lib/arena-assets'

function DuelPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const duelIdFromUrl = searchParams.get('id') || ''
  const isCasual = searchParams.get('casual') === '1' || !!duelIdFromUrl
  useEffect(() => { if (!isCasual) router.replace('/jogar/competitivo') }, [isCasual, router])
  const [activeDuelId, setActiveDuelId] = useState<string>('')
  const [modalOpen, setModalOpen] = useState(true)
  const { user, authResolved, profile } = useAuth()

  // Inicialização neutra segura para evitar Hydration Mismatch #418
  const [currentArena, setCurrentArena] = useState<ArenaDefinition>(() => getDefaultArena())

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        const saved = localStorage.getItem('equipped_arena')
        if (saved) {
          setCurrentArena(getArenaById(saved))
        }
      }
    } catch {}
  }, [])

  // Sincronizar com a arena equipada do perfil do utilizador
  useEffect(() => {
    if ((profile as any)?.equippedArena) {
      setCurrentArena(getArenaById((profile as any).equippedArena))
    }
  }, [profile])

  // Bloqueio Absoluto: Redirecionar utilizadores não autenticados
  useEffect(() => {
    if (isCasual && authResolved && !user && !auth?.currentUser) {
      router.replace('/entrar?redirect=%2Fjogar%2Fduelo%3Fcasual%3D1')
    }
  }, [authResolved, user, router, isCasual])

  // Prioridade ao ID da URL para navegação limpa na revanche
  const effectiveDuelId = duelIdFromUrl || activeDuelId

  const handleDuelChange = (newDuelId: string) => {
    setActiveDuelId(newDuelId)
    router.push(`/jogar/duelo?id=${newDuelId}`)
  }

  const handleOpenMatchmaking = () => {
    if (!user && !auth?.currentUser) {
      router.push('/entrar?redirect=%2Fjogar%2Fduelo%3Fcasual%3D1')
      return
    }
    setModalOpen(true)
  }

  if (!isCasual) return <LoadingQuiz message="A entrar na Liga Portuguesa…" />

  if (!authResolved) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <LoadingQuiz message="A verificar sessão..." submessage="A sincronizar credenciais para o duelo..." />
      </div>
    )
  }

  if (authResolved && !user && !auth?.currentUser) {
    return (
      <div className="relative min-h-screen bg-transparent flex flex-col justify-between overflow-x-hidden">
        <SiteHeader />
        <main className="flex-1 mx-auto w-full max-w-md px-4 py-12 flex items-center justify-center">
          <AuthWallView targetUrl="/jogar/duelo?casual=1" />
        </main>
      </div>
    )
  }

  if (!effectiveDuelId) {
    return (
      <div className="relative min-h-screen bg-transparent flex flex-col justify-between overflow-x-hidden">
        <div className="relative z-20 flex-1 flex flex-col">
          <SiteHeader />

          <main className="flex-1 mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
            <div className="card-game-purple mt-6 overflow-hidden rounded-4xl p-8 sm:p-12 text-center shadow-2xl backdrop-blur-xl border border-white/20">
              <div className="mx-auto grid h-20 w-20 place-items-center rounded-3xl border border-purple-500/50 bg-purple-500/20 text-purple-400 shadow-xl shadow-purple-500/30 animate-pulse">
                <Swords className="h-10 w-10" />
              </div>

              <span className="badge-hud mt-6 text-purple-300 border-purple-500/40 bg-purple-500/20 shadow-sm shadow-purple-500/20">
                <Sparkles className="h-3.5 w-3.5 text-purple-400" />
                Modo livre · Não classificativo
              </span>

              <h1 className="mt-4 font-display text-4xl sm:text-6xl font-black uppercase tracking-tight text-foreground text-glow-purple">
                {currentArena.name}
              </h1>

              {currentArena.meaning && (
                <p className="mt-2 text-xs sm:text-sm text-amber-300 font-bold italic max-w-md mx-auto">
                  “{currentArena.meaning}”
                </p>
              )}

              <p className="mt-3 max-w-lg mx-auto text-sm sm:text-base text-muted-foreground leading-relaxed">
                {currentArena.description || 'Desafia outro jogador em tempo real.'} 10 perguntas e ajudas disponíveis. Sem XP, Açordas ou rating oficial.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={handleOpenMatchmaking}
                  className="button-game-purple w-full sm:w-auto inline-flex items-center justify-center gap-3 rounded-2xl px-10 py-4 font-display text-base sm:text-lg font-black uppercase tracking-wider cursor-pointer"
                >
                  <Swords className="h-5 w-5 fill-current" />
                  <span>Procurar Adversário</span>
                </button>
              </div>
            </div>
          </main>
        </div>

        <DuelMatchmakingModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          onMatchStart={(id) => {
            console.log('[DUEL PAGE] MATCH INICIADO -> TRANSIÇÃO IMEDIATA PARA ARENA:', id)
            handleDuelChange(id)
            setModalOpen(false)
          }}
        />
      </div>
    )
  }

  return (
    <div className="relative isolate w-full min-h-[100dvh] overflow-x-hidden bg-[#080e18]">

      {/* 2. CONTEÚDO DO DUELO (Cards translúcidos sobre a arena) */}
      <div data-duel-stage-container className="relative z-10 w-full min-h-[100dvh] flex flex-col justify-between p-2 sm:p-3 pb-8 max-w-lg mx-auto bg-transparent">
        <DuelArena
          key={effectiveDuelId}
          duelId={effectiveDuelId}
          onDuelChange={handleDuelChange}
          onArenaLoaded={(loadedArena: any) => {
            if (loadedArena) setCurrentArena(typeof loadedArena === 'string' ? getArenaById(loadedArena) : loadedArena)
          }}
        />
      </div>
    </div>
  )
}

export default function DuelPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950 flex items-center justify-center p-4"><LoadingQuiz message="A carregar arena de duelo..." /></div>}>
      <DuelPageContent />
    </Suspense>
  )
}
