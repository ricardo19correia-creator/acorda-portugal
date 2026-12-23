'use client'

import { FUTURE_CATEGORY, isFutureCategory } from '@/lib/future-entry'
import { canUseMeritArena } from '@/lib/merit-arenas'
import { isGuestTrial } from '@/lib/guest-trial'

import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense, Component, type ReactNode, type ErrorInfo } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import { QuizPage } from '@/components/quiz/page'
import { JogarHub } from '@/components/jogar/JogarHub'
import { SiteHeader } from '@/components/site-header'
import { resolveArenaForGame, PORTO_LISBOA_OFFICIAL_ARENA } from '@/src/data/arenaCatalog'
import { AppBackground } from '@/components/AppBackground'
import { useAuth } from '@/components/auth-provider'
import { AuthWallView } from '@/components/auth-wall-modal'
import { safeRandomUUID } from '@/lib/utils'
import { AlertTriangle, RefreshCw, Home, Play } from 'lucide-react'
import { GlobalBackButton } from '@/components/navigation/GlobalBackButton'
import { setGlobalArenaMatchActive } from '@/lib/game-active-state'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  error: Error | null
}

/**
 * Error Boundary específico da rota /jogar para blindar a aplicação
 * contra quedas de runtime e impedir ativação do ecrã global de erro.
 */
export class JogarErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[CRASH /jogar]:', error, errorInfo)
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-slate-950 text-white relative overflow-hidden select-none">
          <div className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-emerald-500/10 blur-[120px]" />
          <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-cyan-500/10 blur-[120px]" />

          <div className="relative z-10 w-full max-w-md rounded-3xl border border-white/10 bg-slate-900/95 p-6 sm:p-8 shadow-2xl backdrop-blur-xl text-center space-y-6 animate-fadeIn">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
              <AlertTriangle className="h-8 w-8 text-amber-400" />
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/5 text-slate-300 border border-white/10">
                <span>🇵🇹</span>
                <span>Acorda Portugal</span>
              </div>

              <h1 className="font-display text-2xl font-black uppercase text-white tracking-tight">
                Recuperação de Partida
              </h1>

              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                O teu progresso e dados de conta estão protegidos. Clica abaixo para recarregar o jogo ou voltar à central.
              </p>

              {this.state.error?.message && (
                <div className="p-2.5 rounded-xl bg-black/60 border border-white/10 text-left font-mono text-[11px] text-rose-300 max-h-24 overflow-y-auto">
                  {this.state.error.message}
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="w-full sm:w-auto flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 px-5 py-3 text-xs font-black uppercase tracking-wider text-slate-950 transition-all shadow-lg shadow-emerald-500/20 active:scale-95 cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Recarregar Jogo</span>
              </button>

              <Link
                href="/jogar"
                onClick={() => this.setState({ hasError: false, error: null })}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 hover:bg-white/10 px-5 py-3 text-xs font-bold text-slate-200 transition-all active:scale-95 cursor-pointer"
              >
                <Play className="h-4 w-4 text-emerald-400" />
                <span>Central de Jogos</span>
              </Link>
            </div>

            <div className="pt-2">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors"
              >
                <Home className="h-3.5 w-3.5" />
                <span>Voltar à Página Principal</span>
              </Link>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

/**
 * Content container que lê com segurança os parâmetros de pesquisa da rota.
 */
function JogarContainer() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user, profile, authResolved } = useAuth()
  const isFresh = searchParams?.get('fresh') === 'true'
  const guestTrial = !!searchParams && isGuestTrial(searchParams)

  const gameParam = searchParams?.get('game') ?? searchParams?.get('gameId') ?? null

  // 🔒 DETERMINAÇÃO ESTRITA DO TIPO DE PARTIDA (CANÓNICO)
  // Uma partida SÓ é evento se gameType === 'event' E tiver eventId real.
  const rawGameType = searchParams?.get('gameType') || searchParams?.get('type')
  const rawEventId = searchParams?.get('eventId') || searchParams?.get('event_id') || searchParams?.get('event')
  const isEventMatch = (rawGameType === 'event' && Boolean(rawEventId)) || Boolean(rawEventId)
  const gameType: 'normal' | 'event' = isEventMatch ? 'event' : 'normal'
  const eventId = isEventMatch ? rawEventId : null
  const eventSlug = isEventMatch
    ? searchParams?.get('eventSlug') || searchParams?.get('event_slug') || (rawEventId === 'porto-lisboa-duelo' ? 'porto-lisboa-o-grande-duelo' : 'primeiro-desafio-nacional-portugal-em-jogo')
    : null

  const rawCategoryParam =
    searchParams?.get('cat') ||
    searchParams?.get('category') ||
    searchParams?.get('categoria') ||
    searchParams?.get('theme') ||
    searchParams?.get('tema') ||
    searchParams?.get('mode') ||
    searchParams?.get('modo') ||
    searchParams?.get('topic') ||
    searchParams?.get('topico')

  const districtParam = searchParams?.get('district') || searchParams?.get('dist') || searchParams?.get('distrito')
  const cityParam = searchParams?.get('city') || searchParams?.get('cidade')
  const playParam =
    searchParams?.get('play') === 'true' ||
    searchParams?.get('play') === '1' ||
    searchParams?.get('start') === 'true' ||
    searchParams?.get('start') === '1' ||
    searchParams?.get('jogar') === 'true' ||
    searchParams?.get('jogar') === '1'
  const arenaParam =
    searchParams?.get('arena') ||
    searchParams?.get('arenaId') ||
    searchParams?.get('arena_id')

  // Uma partida só começa após uma ação explícita do utilizador (parâmetros de partida presentes)
  const futureCategory = isFutureCategory(rawCategoryParam)
  const isMatch = !futureCategory && Boolean(rawCategoryParam || districtParam || cityParam || gameParam || playParam || isEventMatch)

  // Read the operational switch once before each new match. Never interrupt a running quiz.
  const gateKey=isMatch?searchParams.toString():''
  useEffect(() => { if (futureCategory) router.replace(FUTURE_CATEGORY.href) }, [router, futureCategory])
  const [gameGate,setGameGate]=useState<{key:string;blocked:string|null}|null>(null)
  const [gateRetry,setGateRetry]=useState(0)
  useEffect(()=>{
    if(!isMatch||(!user&&(!authResolved||!guestTrial)))return
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),6000)
    let active=true
    fetch('/api/game-status',{cache:'no-store',signal:controller.signal}).then(async res=>{
      if(!res.ok)throw new Error('Estado indisponível')
      const data=await res.json()
      if(active)setGameGate({key:gateKey,blocked:data.maintenanceMode===true?(data.maintenanceMessage||'Novas partidas temporariamente suspensas.'):null})
    }).catch(()=>{if(active)setGameGate({key:gateKey,blocked:'Não foi possível verificar o estado do jogo. Tenta novamente.'})}).finally(()=>clearTimeout(timeout))
    return ()=>{active=false;controller.abort();clearTimeout(timeout)}
  },[gateKey,isMatch,user?.uid,gateRetry,authResolved,guestTrial])

  // Limpeza de resíduos de partida se estiver na Central de Jogo (evita retoma acidental)
  useEffect(() => {
    if (!isMatch) {
      setGlobalArenaMatchActive(false)
      try {
        if (typeof window !== 'undefined') {
          localStorage.removeItem('active_game_session')
          sessionStorage.removeItem('active_game_session')
          sessionStorage.removeItem('ap_error_auto_retried')
        }
      } catch (err) {
        console.warn('[JogarContainer] Limpeza segura de partida:', err)
      }
    }
  }, [isMatch])

  // Se passou distrito ou cidade sem categoria explícita, seleciona o modo territorial
  const normalizedRawCat =
    rawCategoryParam === 'o-meu-distrito' || rawCategoryParam === 'distrito'
      ? 'conquista-do-distrito'
      : rawCategoryParam

  const defaultEventCategory =
    eventId === 'porto-lisboa-duelo' || rawEventId === 'porto-lisboa-duelo' || rawCategoryParam === 'porto-vs-lisboa'
      ? 'porto-vs-lisboa'
      : 'portugal-em-jogo'

  const effectiveCategory =
    normalizedRawCat ||
    (isEventMatch ? defaultEventCategory : null) ||
    (districtParam ? 'conquista-do-distrito' : null) ||
    (cityParam ? 'desafio-cidade' : null) ||
    (gameParam ? 'desafio-nacional' : null) ||
    'desafio-nacional'

  const [equippedArena, setEquippedArena] = useState<string | null>(null)

  // Leitura segura de localStorage exclusivamente dentro de useEffect com try/catch
  useEffect(() => {
    const sync = () => {
      try {
        if (typeof window !== 'undefined') {
          const saved = localStorage.getItem('equipped_arena')
          if (saved && saved !== 'arena_palacio_nacional') {
            setEquippedArena(saved)
          } else if (saved === 'arena_palacio_nacional') {
            const explicitlyEquipped = localStorage.getItem('arena_explicitly_equipped') === 'true'
            if (explicitlyEquipped) {
              setEquippedArena(saved)
            }
          }
        }
      } catch (err) {
        console.warn('[JogarContainer] Erro seguro ao aceder a localStorage:', err)
      }
    }

    sync()
    window.addEventListener('arenaChanged', sync)
    window.addEventListener('inventory_updated', sync)
    window.addEventListener('storage', sync)

    return () => {
      window.removeEventListener('arenaChanged', sync)
      window.removeEventListener('inventory_updated', sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  // Resolução da arena com fallback seguro
  const activeArena = useMemo(() => {
    try {
      const isPortoLisboaEvent =
        effectiveCategory === 'porto-vs-lisboa' ||
        rawCategoryParam === 'porto-vs-lisboa' ||
        eventId === 'porto-lisboa-duelo' ||
        rawEventId === 'porto-lisboa-duelo'

      if (isPortoLisboaEvent) {
        return PORTO_LISBOA_OFFICIAL_ARENA
      }

      const effectiveEquipped = guestTrial ? undefined :
        equippedArena ||
        (profile as any)?.equippedArena ||
        profile?.equipped?.arena ||
        (profile as any)?.equipped_arena

      const res = resolveArenaForGame({
        arenaId: canUseMeritArena(arenaParam,user?profile:null)?arenaParam:undefined,
        categorySlug: effectiveCategory,
        equippedArenaId: canUseMeritArena(effectiveEquipped,user?profile:null)?effectiveEquipped:undefined,
      })
      return res?.arena || null
    } catch (e) {
      console.warn('[JogarContainer] Aviso ao resolver arena:', e)
      return null
    }
  }, [arenaParam, effectiveCategory, equippedArena, profile, rawCategoryParam, eventId, rawEventId, user, guestTrial])

  if (!authResolved && !user) {
    return isMatch ? null : <SiteHeader />
  }

  // 🔒 BLOQUEIO DE VISITANTES DURANTE UMA PARTIDA ATIVA
  if (isMatch && !user && !guestTrial) {
    const currentTarget = typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/jogar'
    return (
      <div className="relative min-h-[100dvh] w-full isolate overflow-x-hidden bg-transparent text-white flex flex-col justify-between">
        <AppBackground />
        <div className="relative z-20 w-full max-w-4xl mx-auto pt-4 px-4">
          <GlobalBackButton showAlways={true} fallbackUrl="/" variant="standalone" />
        </div>
        <main className="relative z-10 w-full max-w-4xl mx-auto min-h-[calc(100dvh-5rem)] p-2 sm:p-4 flex items-center justify-center bg-transparent">
          <AuthWallView targetUrl={currentTarget} />
        </main>
      </div>
    )
  }

  if(futureCategory) return <main className="grid min-h-[50dvh] place-items-center text-white">
    <a href={FUTURE_CATEGORY.href}>Ver o próximo evento</a>
  </main>

  if(isMatch&&(user||guestTrial)&&(gameGate?.key!==gateKey||gameGate.blocked)){
    return <div className="min-h-[100dvh] grid place-items-center bg-slate-950 text-white p-5"><div className="max-w-md rounded-3xl border border-white/15 bg-slate-900 p-6 text-center space-y-4">
      {gameGate?.key===gateKey&&gameGate.blocked?<><AlertTriangle className="mx-auto text-amber-300" size={36}/><h1 className="text-xl font-black">Partida temporariamente indisponível</h1><p className="text-sm text-slate-300">{gameGate.blocked}</p><button onClick={()=>{setGameGate(null);setGateRetry(v=>v+1)}} className="rounded-xl bg-emerald-500 text-slate-950 font-bold p-3 w-full">Tentar novamente</button><button onClick={()=>router.push('/jogar')} className="text-slate-300 text-sm">Voltar à central</button></>:<><RefreshCw className="animate-spin mx-auto text-emerald-400" size={32}/><p>A preparar a arena…</p></>}
    </div></div>
  }

  // 1. PARTIDA ATIVA: Renderiza o motor de quiz oficial sem qualquer alteração interna
  if (isMatch) {
    return (
      <div className="relative h-[100dvh] max-h-[100dvh] w-full isolate overflow-hidden bg-transparent text-white flex flex-col justify-between">
        {/* FUNDO DA ARENA OFICIAL DO JOGO */}
        <AppBackground customImage={activeArena ? activeArena.assetPath : '/arenas/Terreiro Dourado.jpg'} />

        {/* CONTEÚDO DO TABULEIRO DE QUIZ */}
        <main className="relative z-10 w-full max-w-4xl mx-auto h-full max-h-[100dvh] p-0 flex flex-col justify-between bg-transparent overflow-hidden">
          <QuizPage
            gameType={gameType}
            eventId={eventId}
            eventSlug={eventSlug}
            categorySlug={effectiveCategory}
            guestTrial={guestTrial}
          />
        </main>
      </div>
    )
  }

  // 2. CENTRAL DE JOGO (LOBBY): Interface limpa, rápida e premium
  return (
    <>
      <SiteHeader />
      <div className="relative flex-1 min-h-0 w-full isolate overflow-x-hidden bg-transparent text-white flex flex-col justify-between">
        <AppBackground />
        <main className="relative z-10 w-full flex-1 min-h-0 flex flex-col justify-start bg-transparent">
          <JogarHub
            onStartClassicMatch={(gameId) => {
              const nextId = gameId || safeRandomUUID()
              router.push(`/jogar?gameType=normal&cat=desafio-nacional&game=${nextId}`)
            }}
          />
        </main>
      </div>
    </>
  )
}

/**
 * Página principal da rota /jogar com Suspense e ErrorBoundary estritos
 */
export default function JogarPage() {
  return (
    <JogarErrorBoundary>
      <Suspense
        fallback={
          <>
            <SiteHeader />
            <div className="flex-1 grid place-items-center py-16" role="status" aria-label="A carregar">
              <div className="h-8 w-8 rounded-full border-2 border-amber-400 border-t-transparent animate-spin" />
            </div>
          </>
        }
      >
        <JogarContainer />
      </Suspense>
    </JogarErrorBoundary>
  )
}
