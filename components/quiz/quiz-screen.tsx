'use client'
import { progressiveQuestions, DIFFICULTY_NAMES, questionTier, difficultyFactor } from '@/lib/journey'

import { AidArtwork } from '@/components/aid-artwork'
import { submitXpReward } from '@/lib/pending-xp'
import { isVisualCategory, isPlayableVisualQuestion, visualQuestionPool } from '@/lib/visual-questions'
import visualStyles from './visual-quiz.module.css'
import { VisualZoom } from './visual-zoom'
import matchStyles from './match-arena.module.css'
import { ArenaAtmosphere } from './arena-vista'
import { getArenaPresentation } from '@/lib/arena-presentation'
import { canUseMeritArena } from '@/lib/merit-arenas'
import { StudioFrame } from './studio-frame'
import { RoundSpectacle, LockMeter } from './round-spectacle'
import { useMatchSoundscape } from '@/hooks/use-match-soundscape'
import { MATCH_LOCK_MS, MATCH_CORRECT_HOLD_MS, MATCH_WRONG_HOLD_MS } from '@/lib/match-presentation'
import { EMERGENCY_FALLBACK_QUESTIONS } from '@/lib/emergency-questions'

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Sparkles,
  CheckCircle2,
  XCircle,
  ChevronRight,
  Lightbulb,
  Flame,
  Clock,
  Coins,
  Lock,
  Flag,
  AlertTriangle,
  Star,
  Crown,
  FastForward,
} from 'lucide-react'
import { QuestionReportModal } from '@/components/question-report-modal'
import type { UserProfile } from '@/components/player-card'
import { PlayerAvatar } from '@/components/player-avatar'
import { resolveArenaForGame, CANONICAL_ARENAS, PORTO_LISBOA_OFFICIAL_ARENA } from '@/src/data/arenaCatalog'
import { ArenaRenderer } from '@/components/ArenaRenderer'
import { ArenaCinematicIntro } from '@/components/ArenaCinematicIntro'
import { setGlobalArenaMatchActive } from '@/lib/game-active-state'
import { logGameFlow } from '@/lib/game-session'
import { useAuth } from '@/components/auth-provider'
import { auth } from '@/lib/firebase'
import { AuthWallView } from '@/components/auth-wall-modal'
import { guestTrialUrl } from '@/lib/guest-trial'
import { useEconomy } from '@/context/economy-context'
import { useGameTheme } from '@/context/game-theme-context'
import {
  saveAnsweredQuestions,
  loadQuestionsPool,
  selectBalancedMatchQuestions,
  getUserAnsweredHistory,
  recordUserQuestionBatch,
  getRecentQuestionIds,
  cleanQuestionPrompt,
} from '@/src/lib/questionEngine'
import type { Question } from '@/src/types/quiz'
import { calculateMatchCoinReward, getDifficultyMultiplier } from '@/src/data/economy'
import { QuizPowerUpsBar } from '@/components/quiz/quiz-powerups-bar'
import { AidPreviewModal } from '@/components/quiz/aid-preview-modal'
import { CANONICAL_AIDS } from '@/lib/aid-service'
import { speakHost } from '@/components/competition/client'
import { useLunaCall } from '@/hooks/use-luna-call'
import { LunaCallModal } from '@/components/quiz/luna-call-modal'
import { CallChooser } from '@/components/quiz/call-directory'
import { useGameAids } from '@/hooks/use-game-aids'
import { GameExitControl } from '@/components/game-exit-modal'
import { playEmoteSound } from '@/lib/sound-engine'
import { type EmoteItem } from '@/src/data/emotes'
import { safeRandomUUID } from '@/lib/utils'

import {
  CATEGORIES,
  type QuizQuestion,
  getCategoryBySlug,
  getDistrictTerritory,
} from '@/lib/game-data'
import { calculateLevelProgress } from '@/lib/progression'
import { awardMatchReward, type MatchRewardOutcome } from '@/lib/xp-service'
import { getCanonicalCategory, type MatchAnswerPayload } from '@/lib/category-registry'
import { type GameActivityType } from '@/src/types/quiz'

import {
  AnswerOption,
  type AnswerState,
} from '@/components/quiz/answer-option'
import {
  ResultScreen,
  type QuizResult,
} from '@/components/quiz/result-screen'
import {
  QUESTION_TIME_SECONDS,
  calculateTimeBonus,
  WARNING_TIME_THRESHOLD,
} from '@/config/quiz'
import { cn } from '@/lib/utils'

const MAX_SECONDS = QUESTION_TIME_SECONDS
const QUESTIONS_PER_GAME = 10

type Phase = 'answering' | 'revealed' | 'finished'

export type GameQuestion = QuizQuestion & {
  image?: string
  pergunta?: string
  opcoes?: [string, string, string, string] | string[]
  respostaCorreta?: number
  correctAnswer?: number
  explicacao?: string
}

type OptionKey = 'A' | 'B' | 'C' | 'D'

function shuffle<T>(array: T[]): T[] {
  if (!Array.isArray(array)) return []
  const copy = [...array]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function resolveCategoryInfo(
  categorySlug: string,
  subcategorySlug?: string | null,
  districtParam?: string | null,
  cityParam?: string | null,
): { name: string; subtitle?: string; emoji: string; special?: boolean } {
  if (districtParam || categorySlug === 'conquista-do-distrito' || categorySlug === 'o-meu-distrito' || categorySlug === 'distrito') {
    const distName = districtParam || 'Portugal'
    const distInfo = getDistrictTerritory(distName)
    return {
      name: `Meu Distrito: ${distName}`,
      subtitle: distInfo?.titleBadge || 'Classificação & Poder Territorial Distrital',
      emoji: '📍',
      special: false,
    }
  }
  if (cityParam || categorySlug === 'desafio-cidade' || categorySlug === 'cidade') {
    const cityName = cityParam || 'Local'
    return {
      name: `Desafio Local`,
      subtitle: `Conhecimento Local de ${cityName}`,
      emoji: '🏙️',
      special: false,
    }
  }
  if (
    categorySlug === 'porto-vs-lisboa' ||
    categorySlug === 'porto-lisboa' ||
    categorySlug === 'porto-lisboa-duelo' ||
    (categorySlug.includes('porto') && categorySlug.includes('lisboa'))
  ) {
    return {
      name: 'PORTO ⚔️ LISBOA',
      subtitle: 'O Grande Duelo — Evento Oficial Especial',
      emoji: '⚔️',
      special: true,
    }
  }
  if (
    categorySlug === 'portugal-em-jogo' ||
    categorySlug.includes('portugal-em-jogo') ||
    categorySlug === 'evento' ||
    categorySlug === 'evento-portugal-em-jogo'
  ) {
    return {
      name: 'COROA DE PORTUGAL',
      subtitle: 'Temporada 01 — Competição Nacional',
      emoji: '🏆',
      special: true,
    }
  }
  if (categorySlug === 'desafio-nacional' || categorySlug === 'nacional' || categorySlug === 'quick') {
    return { name: 'Desafio Nacional', subtitle: 'Conhecimento Geral de Portugal', emoji: '🇵🇹', special: false }
  }
  if (categorySlug === 'modo-aleatorio' || categorySlug === 'aleatorio') {
    return { name: 'Modo Aleatório', subtitle: 'Roleta de Conhecimento Imprevisível', emoji: '🎲', special: true }
  }
  if (categorySlug === 'modo-maluco' || categorySlug === 'perguntas-idiotas') {
    return { name: 'Modo Maluco', subtitle: 'Humor & Caos Insano', emoji: '🤪', special: true }
  }
  if (categorySlug === 'desafio-visual') {
    return { name: 'Desafio Visual', subtitle: 'Observação & Detalhe', emoji: '👁️', special: true }
  }

  const cat = getCategoryBySlug(categorySlug)
  if (cat) {
    let subTitle = cat.description
    if (subcategorySlug) {
      const sub = cat.subcategories.find((s) => s.id === subcategorySlug || s.name.toLowerCase() === subcategorySlug.toLowerCase())
      if (sub) {
        subTitle = sub.name
      }
    }
    return { name: cat.name, subtitle: subTitle, emoji: cat.emoji, special: cat.special }
  }

  const category = CATEGORIES.find((item) => item.slug === categorySlug)
  if (category) {
    return { name: category.name, emoji: '🇵🇹', special: category.special }
  }

  const formatted = (categorySlug || 'Desafio').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  return { name: formatted, emoji: '🇵🇹', special: false }
}

/**
 * Perguntas de emergência garantidas caso a base de dados falhe ou retorne vazio
 */

function formatEngineQuestion(q: any, index: number, total: number): GameQuestion {
  const rawPrompt = q?.question || q?.pergunta || 'Pergunta sobre Portugal'
  const cleanPrompt = cleanQuestionPrompt(rawPrompt)

  let rawOpts: string[] = []
  if (Array.isArray(q?.options)) {
    rawOpts = q.options.map((opt: any) => (typeof opt === 'string' ? opt : opt?.text || opt?.label || String(opt || '')))
  } else if (Array.isArray(q?.opcoes)) {
    rawOpts = q.opcoes.map((opt: any) => (typeof opt === 'string' ? opt : opt?.text || opt?.label || String(opt || '')))
  }

  if (rawOpts.length === 0) {
    rawOpts = ['Opção A', 'Opção B', 'Opção C', 'Opção D']
  }
  while (rawOpts.length < 4) {
    rawOpts.push(`Alternativa ${rawOpts.length + 1}`)
  }

  let correctIndex = 0
  if (typeof q?.correctAnswer === 'number' && q.correctAnswer >= 0 && q.correctAnswer <= 3) {
    correctIndex = q.correctAnswer
  } else if (typeof q?.respostaCorreta === 'number' && q.respostaCorreta >= 0 && q.respostaCorreta <= 3) {
    correctIndex = q.respostaCorreta
  } else if (typeof q?.correct === 'number' && q.correct >= 0 && q.correct <= 3) {
    correctIndex = q.correct
  } else if (typeof q?.correct === 'string') {
    const keyIdx = ['A', 'B', 'C', 'D'].indexOf(q.correct.toUpperCase())
    if (keyIdx >= 0) correctIndex = keyIdx
  }

  const correctText = rawOpts[correctIndex] || rawOpts[0]

  const shuffled = shuffle(
    rawOpts.map((text, i) => ({
      originalIndex: i,
      text,
    }))
  )
  const reindexed = shuffled.map((item, i) => ({
    key: (['A', 'B', 'C', 'D'][i] || 'A') as OptionKey,
    text: item.text,
  }))
  const newCorrectKey = reindexed.find((opt) => opt.text === correctText)?.key ?? 'A'
  const newCorrectIdx = ['A', 'B', 'C', 'D'].indexOf(newCorrectKey)
  const explanation = q?.explanation || q?.explicacao || `Resposta correta: ${correctText}`

  return {
    id: q?.id ? String(q.id) : `q_${index + 1}`,
    index: index + 1,
    total,
    question: cleanPrompt,
    pergunta: cleanPrompt,
    category: q?.category || q?.tema || 'geral',
    subcategory: q?.subcategory || q?.subtema,
    district: q?.district || q?.distrito,
    city: q?.city || q?.cidade,
    difficulty: Number(q?.difficulty || q?.dificuldadeNivel) || 2,
    options: reindexed,
    opcoes: reindexed.map((o) => o.text) as [string, string, string, string],
    correct: newCorrectKey,
    correctAnswer: newCorrectIdx,
    respostaCorreta: newCorrectIdx,
    explanation,
    explicacao: explanation,
    points: (Number(q?.difficulty) || 2) >= 4 ? 300 : (Number(q?.difficulty) || 2) === 3 ? 200 : 100,
    image: q?.image || q?.visual?.imageUrl,
  }
}

function createGameQuestions(
  categorySlug: string,
  subcategorySlug?: string | null,
  difficultyParam?: string | null,
  districtParam?: string | null,
  cityParam?: string | null,
  userId?: string,
  cloudAnsweredIds?: string[],
): GameQuestion[] {
  try {
    const competitive = /evento|portugal-em-jogo|porto.*lisboa/i.test(categorySlug)
    const rawPool = loadQuestionsPool(
      categorySlug,
      competitive ? Number(difficultyParam) || 2 : undefined,
      subcategorySlug || undefined,
      districtParam || undefined,
      cityParam || undefined
    )
    const catLower = (categorySlug || '').toLowerCase().trim()
    const isNational =
      !catLower ||
      catLower === 'desafio-nacional' ||
      catLower === 'desafio nacional' ||
      catLower === 'nacional' ||
      catLower === 'quick' ||
      catLower === 'todos' ||
      catLower === 'jogar-tudo' ||
      catLower === 'modo-aleatorio' ||
      catLower === 'aleatorio' ||
      catLower.includes('portugal-em-jogo') ||
      catLower.includes('evento')

    // Obter histórico individual do utilizador (local cache + Firestore)
    const { seenSet, recentOrder, activeReservedIds } = getUserAnsweredHistory(userId, cloudAnsweredIds)
    for(const id of activeReservedIds)seenSet.add(id)

    const selected = selectBalancedMatchQuestions(
      rawPool,
      QUESTIONS_PER_GAME,
      seenSet,
      isNational,
      recentOrder
    )

    if (Array.isArray(selected) && selected.length > 0) {
      // Registar imediatamente os IDs na cache local do jogador para evitar repetição em partidas consecutivas
      const selectedIds = selected.map((q) => q.id)
      recordUserQuestionBatch(userId, selectedIds)

      return selected.map((q, i) => formatEngineQuestion(q, i, selected.length))
    }
  } catch (err) {
    console.error('[CRASH /jogar]: Erro na geração de perguntas:', err)
  }
  return []
}

export function QuizScreen({
  categorySlug,
  subcategorySlug,
  difficultyParam,
  districtParam,
  cityParam,
  gameId,
  arenaParam,
  eventId,
  eventSlug,
  gameType = 'normal',
  isFresh = false,
  userId,
  accountProfile,
  guestTrial = false,
}: {
  categorySlug: string
  subcategorySlug?: string | null
  difficultyParam?: string | null
  districtParam?: string | null
  cityParam?: string | null
  gameId: string
  arenaParam?: string | null
  eventId?: string | null
  eventSlug?: string | null
  gameType?: GameActivityType
  isFresh?: boolean
  userId?: string
  accountProfile?: any
  guestTrial?: boolean
}) {
  const router = useRouter()

  // Sinalizar partida ativa para desligar imediatamente o vídeo global e dar 100% de foco à arena
  useEffect(() => {
    setGlobalArenaMatchActive(true)
    return () => {
      setGlobalArenaMatchActive(false)
    }
  }, [])
  const category = useMemo(
    () => resolveCategoryInfo(categorySlug, subcategorySlug, districtParam, cityParam),
    [categorySlug, subcategorySlug, districtParam, cityParam]
  )

  const diffLevel = useMemo(() => {
    const d = Number(difficultyParam)
    if (!isNaN(d) && d >= 1 && d <= 5) return d
    const str = String(difficultyParam || '').toLowerCase()
    if (str.includes('facil') || str.includes('fácil') || str === '1') return 1
    if (str.includes('medio') || str.includes('médio') || str === '3') return 3
    if (str.includes('dificil') || str.includes('difícil') || str === '4') return 4
    if (str.includes('mestre') || str === '5') return 5
    return 2
  }, [difficultyParam])

  // Contextos globais protegidos
  const { user, profile, authResolved, profileLoading, updateProfileLocally } = useAuth()
  const { addCoins } = useEconomy()
  const { setCurrentStreak } = useGameTheme()

  // 1. GESTÃO ESTRITA DE AUTENTICAÇÃO
  const effectiveUserId = guestTrial ? '' : userId || user?.uid || ''
  const effectiveDisplayName = guestTrial ? 'Convidado' : user?.displayName || profile?.displayName || 'Explorador'
  const effectiveAnsweredIds = guestTrial ? [] : (accountProfile as any)?.answeredQuestionIds || profile?.answeredQuestionIds || []

  // 2. ESTADOS DA PARTIDA (DECLARADOS NO TOPO PARA EVITAR QUALQUER TDZ REFERENCEERROR)
  const [step, setStep] = useState(0)
  const [phase, setPhase] = useState<Phase>('answering')
  const [selected, setSelected] = useState<OptionKey | null>(null)
  const [seconds, setSeconds] = useState(60)
  const [score, setScore] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)
  const [streak, setStreak] = useState(0)
  const [bestStreak, setBestStreak] = useState(0)
  const [rewardOutcome, setRewardOutcome] = useState<MatchRewardOutcome | null>(null)
  const [eventMatchOutcome, setEventMatchOutcome] = useState<any>(null)
  const [savingReward, setSavingReward] = useState<boolean>(false)
  const [rewardSyncError, setRewardSyncError] = useState<string | null>(null)
  const [isReportModalOpen, setIsReportModalOpen] = useState(false)
  const [isLoadingMatch, setIsLoadingMatch] = useState<boolean>(false)
  const [isRecovering, setIsRecovering] = useState<boolean>(false)
  const [equippedArenaId, setEquippedArenaId] = useState<string | null>(null)
  const [showCinematicIntro, setShowCinematicIntro] = useState<boolean>(false)
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null)
  const [previousLevel, setPreviousLevel] = useState<number | null>(null)
  const [isExitModalOpen, setIsExitModalOpen] = useState(false)
  const [reactionCooldown, setReactionCooldown] = useState(0)
  const [isFinalizingMatch, setIsFinalizingMatch] = useState(false)

  // 3. REFS ESTÁVEIS
  const authSyncDoneRef = useRef(false)
  const eventInitDoneRef = useRef(false)
  const [eventReadyId, setEventReadyId] = useState<string | null>(null)
  const [eventInitError, setEventInitError] = useState<string | null>(null)
  const [eventInitRetry, setEventInitRetry] = useState(0)
  const eventReady = gameType !== 'event' || eventReadyId === gameId
  const recordedAnswersRef = useRef<MatchAnswerPayload[]>([])
  const questionStartTimeRef = useRef<number>(Date.now())
  const isLockingInRef = useRef(false)
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const advancingStepRef = useRef<number | null>(null)
  const cancelReveal = useCallback(() => {
    if (revealTimerRef.current !== null) clearTimeout(revealTimerRef.current)
    revealTimerRef.current = null
    isLockingInRef.current = false
  }, [])
  useEffect(() => cancelReveal, [cancelReveal])
  const abortControllerRef = useRef<AbortController | null>(null)
  const hasCleanedSessionRef = useRef(false)

  // Limpeza autoritativa de sessões anteriores
  const cleanOldSessionStorage = useCallback(() => {
    if (guestTrial) return
    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('active_game_session')
        localStorage.removeItem('active_session_id')
        sessionStorage.removeItem('active_game_session')
        sessionStorage.removeItem('active_session_id')
        sessionStorage.removeItem('ap_error_auto_retried')
        if (gameType !== 'event') {
          localStorage.removeItem('active_event')
          localStorage.removeItem('activeEvent')
          localStorage.removeItem('currentEvent')
          localStorage.removeItem('eventId')
          localStorage.removeItem('event_id')
          sessionStorage.removeItem('active_event')
          sessionStorage.removeItem('activeEvent')
          sessionStorage.removeItem('currentEvent')
          sessionStorage.removeItem('eventId')
          sessionStorage.removeItem('event_id')
        }
        if (gameId) {
          sessionStorage.removeItem(`ap_quiz_state_${gameId}`)
          localStorage.removeItem(`ap_quiz_state_${gameId}`)
        }
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const key = localStorage.key(i)
          if (
            key &&
            (key.startsWith('ap_quiz_state_') ||
              key.startsWith('quiz_') ||
              key === 'active_game_session' ||
              key === 'active_session_id')
          ) {
            localStorage.removeItem(key)
          }
        }
        for (let i = sessionStorage.length - 1; i >= 0; i--) {
          const key = sessionStorage.key(i)
          if (
            key &&
            (key.startsWith('ap_quiz_state_') ||
              key.startsWith('quiz_') ||
              key === 'active_game_session' ||
              key === 'active_session_id')
          ) {
            sessionStorage.removeItem(key)
          }
        }
      }
    } catch (cleanErr) {
      console.warn('[QuizScreen] Erro na limpeza segura de storage:', cleanErr)
    }
  }, [gameId, guestTrial])

  // Limpeza única e segura ao montar a partida
  useEffect(() => {
    if (!hasCleanedSessionRef.current) {
      hasCleanedSessionRef.current = true
      cleanOldSessionStorage()
    }
  }, [cleanOldSessionStorage])

  // Perguntas iniciais geradas com o motor anti-repetição por utilizador
  const [quizQuestions, setQuizQuestions] = useState<GameQuestion[]>(() =>
    createGameQuestions(
      categorySlug,
      subcategorySlug,
      difficultyParam,
      districtParam,
      cityParam,
      effectiveUserId,
      effectiveAnsweredIds
    )
  )

  // Sincronização reactiva: quando o utilizador autenticado carrega o perfil do Firestore
  // e o jogador ainda está na pergunta 1 sem ter dado respostas, atualiza a pool com o histórico completo
  useEffect(() => {
    if (!guestTrial && gameType !== 'event' && !authSyncDoneRef.current && user?.uid && profile?.answeredQuestionIds?.length) {
      authSyncDoneRef.current = true
      if (step === 0 && phase === 'answering' && recordedAnswersRef.current.length === 0) {
        const fresh = createGameQuestions(
          categorySlug,
          subcategorySlug,
          difficultyParam,
          districtParam,
          cityParam,
          user.uid,
          profile.answeredQuestionIds
        )
        if (fresh && fresh.length > 0) {
          setQuizQuestions(fresh)
        }
      }
    }
  }, [user?.uid, profile?.answeredQuestionIds, categorySlug, subcategorySlug, difficultyParam, districtParam, cityParam, step, phase])

  // The timer and UI stay locked until the server confirms the exact reserved questions.
  useEffect(() => {
    if (gameType !== 'event' || !eventId || !user?.uid) return
    let cancelled = false
    setEventInitError(null)
    setEventReadyId(null)
    const init = async () => {
      try {
        const token = await user.getIdToken()
        const res = await fetch('/api/events/match/init', {method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer '+token},
          body:JSON.stringify({eventId,eventSlug:'coroa-de-portugal',matchId:gameId,gameType:'event'})})
        const data = await res.json()
        if (!res.ok || !Array.isArray(data.questions) || data.questions.length !== 10) throw new Error(data.error || 'Não foi possível reservar a partida.')
        if (cancelled) return
        setQuizQuestions(data.questions.map((q: any, i: number) => formatEngineQuestion(q,i,10)))
        setSeconds(60)
        questionStartTimeRef.current = Date.now()
        setEventReadyId(gameId)
      } catch (error) {
        if (!cancelled) setEventInitError(error instanceof Error ? error.message : 'Não foi possível iniciar a partida.')
      }
    }
    void init()
    return () => { cancelled = true }
  }, [gameType, eventId, gameId, user, eventInitRetry])

  // Sincronização segura de arena equipada com try/catch dentro de useEffect
  useEffect(() => {
    const sync = () => {
      try {
        if (typeof window !== 'undefined') {
          const saved = localStorage.getItem('equipped_arena')
          if (saved && saved !== 'arena_palacio_nacional') {
            setEquippedArenaId(saved)
          } else if (saved === 'arena_palacio_nacional') {
            const explicitlyEquipped = localStorage.getItem('arena_explicitly_equipped') === 'true'
            if (explicitlyEquipped) {
              setEquippedArenaId(saved)
            }
          }
        }
      } catch (err) {
        console.warn('[QuizScreen] Erro ao ler arena do storage:', err)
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

  // Resolução Autoritativa da Arena (Prioridade: Evento Oficial -> URL -> LocalStorage -> Perfil -> Padrão SSOT)
  const arenaResolution = useMemo(() => {
    try {
      if (eventId === 'coroa-de-portugal-2026') {
        return resolveArenaForGame({arenaId:'arena_sala_do_trono', categorySlug})
      }
      const isPortoLisboaEvent =
        categorySlug === 'porto-vs-lisboa' ||
        categorySlug === 'porto-lisboa' ||
        eventId === 'porto-lisboa-duelo' ||
        arenaParam === 'arena_porto_lisboa' ||
        arenaParam === 'porto-lisboa'

      if (isPortoLisboaEvent) {
        return { arena: PORTO_LISBOA_OFFICIAL_ARENA, isExplicit: true, isFallback: false }
      }

      const effectiveEquipped = guestTrial ? undefined :
        equippedArenaId ||
        (accountProfile as any)?.equippedArena ||
        accountProfile?.equipped?.arena ||
        (accountProfile as any)?.equipped_arena ||
        (profile as any)?.equippedArena ||
        profile?.equipped?.arena

      const allowed=(id?:string|null)=>canUseMeritArena(id,user?profile:null)||canUseMeritArena(id,user?accountProfile:null)
      return resolveArenaForGame({
        arenaId: allowed(arenaParam)?arenaParam:undefined,
        categorySlug,
        equippedArenaId: allowed(effectiveEquipped)?effectiveEquipped:undefined,
      })
    } catch (err) {
      console.warn('[QuizScreen] Erro na resolução da arena:', err)
      return { arena: CANONICAL_ARENAS[0], isExplicit: false, isFallback: true }
    }
  }, [arenaParam, categorySlug, eventId, equippedArenaId, accountProfile, profile, user, guestTrial])

  const activeArena = arenaResolution?.arena || CANONICAL_ARENAS[0]

  // Registo de fluxo autoritativo: criação de partida e seleção de arena
  useEffect(() => {
    logGameFlow('MATCH_CREATE', {
      gameId,
      categorySlug,
      categoryName: category?.name,
      difficulty: diffLevel,
      equippedArenaId,
    })
    if (activeArena) {
      logGameFlow('ARENA_SELECT', {
        categorySlug,
        arenaId: activeArena.id,
        arenaName: activeArena.name,
        isFallback: arenaResolution.isFallback,
        isExplicit: arenaResolution.isExplicit,
      })
    }
  }, [gameId, categorySlug, category?.name, diffLevel, equippedArenaId, activeArena, arenaResolution.isFallback, arenaResolution.isExplicit])

  // Aliases canónicos para controlo de carregamento (desativados incondicionalmente para entrada direta)
  const isLoading = false
  const setIsLoading = useCallback((_: boolean) => {}, [])
  const setRecovering = useCallback((_: boolean) => {}, [])

  // BLINDAGEM DO BANCO DE PERGUNTAS (DECLARAÇÃO ESTÁVEL PARA EXECUÇÃO SEGURA DOS HOOKS)
  const isVisualMode = isVisualCategory(categorySlug)
  const questions = useMemo(() => {
    if (isVisualMode) {
      const valid = quizQuestions.filter(isPlayableVisualQuestion)
      return valid
    }
    return quizQuestions
  }, [quizQuestions, isVisualMode, subcategorySlug])
  const currentIndex = Math.min(Math.max(0, step), Math.max(0, (questions?.length || 1) - 1))
  const rawQ = questions[currentIndex] || questions[0] || EMERGENCY_FALLBACK_QUESTIONS[0]

  // Normalização estrita da pergunta ativa para impedir qualquer runtime crash ou loading infinito
  const currentQuestion = useMemo(() => {
    const prompt = rawQ?.question || rawQ?.pergunta || 'Pergunta sobre Portugal'

    const opts =
      Array.isArray(rawQ?.options) && rawQ.options.length >= 2
        ? rawQ.options
        : Array.isArray(rawQ?.opcoes)
        ? rawQ.opcoes.map((o: any, idx: number) => ({
            key: (['A', 'B', 'C', 'D'][idx] || 'A') as OptionKey,
            text: typeof o === 'string' ? o : o?.text || String(o || ''),
          }))
        : [
            { key: 'A' as OptionKey, text: 'Opção A' },
            { key: 'B' as OptionKey, text: 'Opção B' },
            { key: 'C' as OptionKey, text: 'Opção C' },
            { key: 'D' as OptionKey, text: 'Opção D' },
          ]

    const opcoesList: [string, string, string, string] =
      Array.isArray(rawQ?.opcoes) && rawQ.opcoes.length >= 2
        ? (rawQ.opcoes as [string, string, string, string])
        : (opts.map((o: any) => o.text || String(o)) as [string, string, string, string])

    return {
      ...rawQ,
      question: prompt,
      pergunta: prompt,
      options: opts,
      opcoes: opcoesList,
      correct: rawQ?.correct || 'A',
      explanation: rawQ?.explanation || rawQ?.explicacao || '',
      explicacao: rawQ?.explicacao || rawQ?.explanation || '',
    }
  }, [rawQ])
  const q = currentQuestion

  const total = questions?.length || 10
  // Only award time / accept input once the exact current image is actually visible.
  const [visualRetry, setVisualRetry] = useState(0)
  const [visualMedia, setVisualMedia] = useState<{ key: string; status: 'ready' | 'error' } | null>(null)
  const visualKey = `${gameId}:${step}:${q.id}:${visualRetry}`
  const visualStatus = visualMedia?.key === visualKey ? visualMedia.status : 'loading'
  const visualReady = questions.length > 0 && eventReady && (!isVisualMode || (visualStatus === 'ready' && !showCinematicIntro))
  const visualSrc = q.image && (visualRetry ? `${q.image}?retry=${visualRetry}` : q.image)
  useEffect(() => {
    if (isVisualMode && visualReady) questionStartTimeRef.current = Date.now()
  }, [isVisualMode, visualReady, visualKey])
  useEffect(() => {
    if (!isVisualMode || !visualReady || phase === 'finished') return
    const next = questions[currentIndex + 1]?.image
    if (next) { const image = new Image(); image.src = next }
  }, [isVisualMode, visualReady, questions, currentIndex, phase])

  // Power-Ups Canónicos Unificados (SSOT: idêntico ao 1v1 Multiplayer)
  const {
    stocks: aidStocks,
    isHelpProcessing,
    eliminatedOptions,
    publicVoteResults,
    isFrozen,
    freezeTimeLeft,
    selectedPreviewAid,
    aidToast,
    requestPreview: handleRequestAidPreview,
    cancelPreview: handleCancelAidPreview,
    confirmUseAid: handleConfirmUseAid,
    executeUseAid,
    resetQuestionAids,
    setIsFrozen,
  } = useGameAids({
    gameMode: 'solo',
    currentQuestion: q
      ? {
          id: q.id,
          question: q.question || q.pergunta,
          options: q.options,
          correct: q.correct || (['A', 'B', 'C', 'D'][q.correctAnswer ?? 0] ?? 'A'),
          explanation: q.explanation || q.explicacao,
          category: q.category,
        }
      : null,
    disabled: guestTrial || gameType === 'event' || phase !== 'answering' || selected !== null || !visualReady,
    onFreezeApplied: () => {
      // Congela o cronómetro durante 15s sem somar segundos ao relógio
    },
  })

  const luna = useLunaCall(guestTrial ? undefined : user?.uid, 'solo', gameId, step, q ? {
    id:q.id, question:q.question || q.pergunta, options:q.options, category:q.category, subcategory:q.subcategory,
    correct:q.correct || (['A','B','C','D'][q.correctAnswer ?? 0]), explanation:q.explanation || q.explicacao || '',
  } : null, gameType !== 'event' && phase === 'answering' && selected === null && visualReady && !isFrozen && seconds>0)
  const { playCue, stopCue } = useMatchSoundscape(Boolean((user || guestTrial) && q) && eventReady && phase !== 'finished' && !isFinalizingMatch, luna.blocked || !visualReady || showCinematicIntro ? 'quiet' : phase === 'revealed' ? 'revealed' : selected !== null ? 'locking' : seconds <= WARNING_TIME_THRESHOLD && !isFrozen ? 'urgent' : 'thinking')
  const lunaPauseStart = useRef<number|null>(null)
  useEffect(()=>{
    if (luna.blocked && lunaPauseStart.current===null) lunaPauseStart.current=Date.now()
    else if (!luna.blocked && lunaPauseStart.current!==null) {
      questionStartTimeRef.current+=Date.now()-lunaPauseStart.current
      lunaPauseStart.current=null
    }
  },[luna.blocked])

  // Prevenção de fecho acidental no meio de uma partida
  useEffect(() => {
    if (phase === 'finished') return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [phase])

  // 1. DESISTÊNCIA / ABANDONAR PARTIDA: Limpeza completa e redirecionamento imediato para a página inicial ("/")
  const handleAbandonSolo = useCallback(() => {
    try {
      // 1. Sinalizar saída de partida para restaurar UI global
      setGlobalArenaMatchActive(false)

      // 2. Limpar referências de sessão e storage
      cleanOldSessionStorage()

      // 3. Cancel pending reveal on abandonment.
      cancelReveal()
      stopCue()
      setPhase('finished')
      setIsFrozen(false)
    } catch (e) {
      console.warn('[handleAbandonSolo] Erro ao limpar estado:', e)
    }

    // 4. Redirecionar imediatamente para a página inicial ("/")
    try {
      router.push('/')
    } catch {
      if (typeof window !== 'undefined') {
        window.location.href = '/'
      }
    }
  }, [cleanOldSessionStorage, router, setIsFrozen, cancelReveal, stopCue])

  const result: QuizResult = useMemo(() => {
    const earnedCoins = calculateMatchCoinReward({
      correctCount,
      totalQuestions: total,
      bestStreak,
      difficulty: diffLevel,
    })

    const multiplier = getDifficultyMultiplier(diffLevel)
    const baseMatchXp = correctCount * 50 + Math.round(score / 10)
    const totalXp = Math.round(baseMatchXp * multiplier)

    return {
      score,
      correct: correctCount,
      total,
      xp: totalXp,
      euros: earnedCoins,
      bestStreak,
    }
  }, [score, correctCount, total, bestStreak, diffLevel])

  const processMatchCompletion = useCallback(
    async (gid: string, finalResult: QuizResult) => {
      if (rewardOutcome && !rewardOutcome.alreadyProcessed && !rewardSyncError) return

      // Apenas utilizadores autenticados podem processar partidas e receber recompensas
      if (guestTrial || !user?.uid) {
        return
      }

      setSavingReward(true)
      setRewardSyncError(null)
      try {
        const answeredIds = quizQuestions.map((quest) => String(quest.id)).filter(Boolean)
        if (answeredIds.length > 0 && user?.uid) {
          void saveAnsweredQuestions(user.uid, answeredIds)
        }

        const isTerritoryMatch =
          categorySlug === 'conquista-do-distrito' ||
          categorySlug === 'o-meu-distrito' ||
          categorySlug === 'distrito' ||
          Boolean(districtParam)

        const isCityMatch =
          categorySlug === 'desafio-cidade' ||
          categorySlug === 'cidade' ||
          Boolean(cityParam)

        const isRandomMatch =
          categorySlug === 'modo-aleatorio' ||
          categorySlug === 'aleatorio'

        const matchType = isTerritoryMatch
          ? 'conquista_distrito'
          : isCityMatch
          ? 'desafio_cidade'
          : isRandomMatch
          ? 'modo_aleatorio'
          : 'solo_quiz'

        // =====================================================================
        // DECISÃO ESTRITA DE FINALIZAÇÃO DA PARTIDA:
        // A partida NUNCA pertence ao evento se não for gameType === 'event' && eventId
        // =====================================================================
        if (gameType === 'event' && eventId) {
          // ===================================================================
          // RAMO EVENTO: FINALIZAÇÃO EXCLUSIVA DE PARTIDA DE EVENTO
          // ===================================================================
          try {
            const idToken = await (user as any)?.getIdToken?.()
            if (idToken) {
              console.log(`[EVENT] A submeter resultado da partida de evento ${gid} para o evento ${eventId}...`)
              const evData = await submitXpReward(user?.uid || effectiveUserId, '/api/events/record-match', gid, {
                  matchId: gid, eventId, eventSlug: eventSlug || 'coroa-de-portugal',
                  score: finalResult.score, correctAnswers: finalResult.correct, totalQuestions: finalResult.total,
                  categorySlug: categorySlug || 'portugal-em-jogo', answers: recordedAnswersRef.current, gameType:'event',
              })
              if (auth.currentUser?.uid !== user?.uid) return
              if (evData.success) {
                if (evData) {
                  console.log('[EVENT] Gravação do evento confirmada com sucesso:', evData)
                  setEventMatchOutcome(evData)

                  if (evData.newTotalXp !== undefined) {
                    const eventOutcomeObj: MatchRewardOutcome = {
                      alreadyProcessed: Boolean(evData.alreadyProcessed),
                      matchId: gid,
                      xpEarned: evData.xpReward || evData.eventPointsAdded || 0,
                      coinsEarned: evData.coinReward || 0,
                      oldXp: evData.oldXp ?? Math.max(0, (evData.newTotalXp || 0) - (evData.xpReward || 0)),
                      newTotalXp: evData.newTotalXp,
                      oldCoins: evData.oldCoins ?? Math.max(0, (evData.newTotalCoins || 0) - (evData.coinReward || 0)),
                      newTotalCoins: evData.newTotalCoins,
                      oldLevel: evData.oldLevel ?? calculateLevelProgress(evData.oldXp || 0).currentLevel.level,
                      newLevel: evData.newLevel,
                      leveledUp: Boolean(evData.leveledUp),
                      levelTitle: calculateLevelProgress(evData.newTotalXp).currentLevel.title,
                      oldStreak: typeof evData.oldStreak === 'number' ? evData.oldStreak : 0,
                      newStreak: typeof evData.newStreak === 'number' ? evData.newStreak : 1,
                      unlockedAchievements: [],
                      completedMissions: [],
                    }
                    setRewardOutcome(eventOutcomeObj)

                    setUserProfile((currentProfile) =>
                      currentProfile
                        ? {
                            ...currentProfile,
                            level: evData.newLevel || currentProfile.level,
                            xp: evData.newTotalXp,
                            euros: evData.newTotalCoins,
                            coins: evData.newTotalCoins,
                          }
                        : currentProfile
                    )

                    if (updateProfileLocally) {
                      updateProfileLocally({
                        xp: evData.newTotalXp,
                        level: evData.newLevel,
                        coins: evData.newTotalCoins,
                        euros: evData.newTotalCoins,
                      })
                    }

                    if (typeof window !== 'undefined') {
                      window.dispatchEvent(new CustomEvent('balance_updated', { detail: { uid: user?.uid || effectiveUserId } }))
                      window.dispatchEvent(
                        new CustomEvent('profile_updated', {
                          detail: {
                            uid: user?.uid || effectiveUserId,
                            xp: evData.newTotalXp,
                            level: evData.newLevel,
                            coins: evData.newTotalCoins,
                            euros: evData.newTotalCoins,
                          },
                        })
                      )
                    }
                  }
                }
              } else {
                setRewardSyncError('O resultado da Coroa ainda não foi confirmado.')
              }
            }
          } catch (eventErr) {
            console.warn('[EVENT_MATCH_SUBMISSION_ERROR]', eventErr)
            setRewardSyncError('O resultado da Coroa está por sincronizar. Tenta novamente.')
          }
        } else {
          // ===================================================================
          // RAMO NORMAL: FINALIZAÇÃO EXCLUSIVA DE PARTIDA NORMAL
          // NUNCA TOCA NO EVENTO! NUNCA CHAMA /api/events/record-match!
          // ===================================================================
          setEventMatchOutcome(null)
          try {
            const outcome = await awardMatchReward({
              userId: user?.uid || effectiveUserId,
              matchId: gid,
              categorySlug: categorySlug || 'geral',
              categoryName: category?.name || 'Portugal',
              matchType,
              gameType: 'normal',
              district: districtParam || undefined,
              city: cityParam || undefined,
              correctAnswers: finalResult.correct,
              totalQuestions: finalResult.total,
              score: finalResult.score,
              bestStreak: finalResult.bestStreak,
              difficultyMultiplier: getDifficultyMultiplier(diffLevel),
              answeredQuestionIds: answeredIds,
              answers: recordedAnswersRef.current,
            })

            if (auth.currentUser?.uid !== user?.uid) return
            setRewardOutcome(outcome)

            setUserProfile((currentProfile) =>
              currentProfile
                ? {
                    ...currentProfile,
                    level: outcome.newLevel,
                    xp: outcome.newTotalXp,
                    euros: outcome.newTotalCoins,
                    coins: outcome.newTotalCoins,
                    streak: outcome.newStreak,
                    categoryStats: outcome.categoryStats
                      ? { ...(currentProfile.categoryStats || {}), ...outcome.categoryStats }
                      : currentProfile.categoryStats,
                  }
                : currentProfile
            )

            if (updateProfileLocally) {
              updateProfileLocally({
                xp: outcome.newTotalXp,
                level: outcome.newLevel,
                coins: outcome.newTotalCoins,
                euros: outcome.newTotalCoins,
              })
            }
          } catch (rewardErr) {
            console.error('[CRASH /jogar]: Erro na atribuição de recompensa normal:', rewardErr)
            setRewardSyncError('Não foi possível guardar a recompensa.')
            setRewardOutcome(null)
          }
        }
      } catch (err) {
        console.error('[CRASH /jogar]: Erro geral na conclusão da partida:', err)
        setRewardSyncError('Não foi possível guardar a recompensa.')
      } finally {
        setSavingReward(false)
      }
    },
    [
      guestTrial,
      user,
      gameType,
      categorySlug,
      category?.name,
      diffLevel,
      quizQuestions,
      updateProfileLocally,
      rewardOutcome,
      rewardSyncError,
      effectiveUserId,
      districtParam,
      cityParam,
      eventId,
      eventSlug,
    ]
  )

  const advanceToNextOrFinish = useCallback(async () => {
    if (advancingStepRef.current === step) return
    advancingStepRef.current = step
    cancelReveal()
    if (step + 1 >= total) {
      if (guestTrial) { setPhase('finished'); return }
      setIsFinalizingMatch(true)
      try {
        await processMatchCompletion(gameId, result)
      } finally {
        setIsFinalizingMatch(false)
        setPhase('finished')
      }
      return
    }

    setStep((current) => current + 1)
    setSelected(null)
    resetQuestionAids()
    setSeconds(60)
    questionStartTimeRef.current = Date.now()
    setPhase('answering')
  }, [step, total, gameId, result, processMatchCompletion, resetQuestionAids, cancelReveal, guestTrial])

  const handleSkipQuestion = useCallback(() => {
    if (phase !== 'answering' || !q || !visualReady || selected !== null || isLockingInRef.current || luna.blocked || advancingStepRef.current === step) return
    const elapsedSec = Math.max(0.3, Math.min(60, Number(((Date.now() - questionStartTimeRef.current) / 1000).toFixed(1))))
    try {
      recordedAnswersRef.current.push({
        questionId: String(q.id),
        categoryId: getCanonicalCategory(q.category, q.subcategory, String(q.id), q.question),
        category: q.category,
        subcategory: q.subcategory,
        prompt: q.question,
        selectedOption: '',
        isCorrect: false,
        answeredAt: Date.now(),
        timeSpentSeconds: elapsedSec,
      })
    } catch {}
    setStreak(0)
    setCurrentStreak(0)
    advanceToNextOrFinish()
  }, [phase, q, advanceToNextOrFinish, setCurrentStreak, visualReady, selected, luna.blocked, step])

  const reveal = useCallback(
    (choice: OptionKey) => {
      if (phase !== 'answering' || !q || !visualReady || selected !== null || isLockingInRef.current || luna.blocked || advancingStepRef.current === step) {
        return
      }

      // 4. QUANDO O JOGADOR SELECIONA UMA RESPOSTA:
      // Destacar imediatamente a opção selecionada (âmbar de lock-in de concurso)
      isLockingInRef.current = true
      setSelected(choice)
      setIsFrozen(false)
      playCue('lock')
      const selectedAt = Date.now()
      const selectedSeconds = seconds

      const elapsedSec = Math.max(0.3, Math.min(60, Number(((Date.now() - questionStartTimeRef.current) / 1000).toFixed(1))))

      // Selection is definitive now; the following delay is presentation only.
      revealTimerRef.current = setTimeout(() => {
        revealTimerRef.current = null
        if (!isLockingInRef.current) return
        const hit = choice === q.correct

        // Registo da resposta canónica para relatório final
        try {
          recordedAnswersRef.current.push({
            questionId: String(q.id),
            categoryId: getCanonicalCategory(q.category, q.subcategory, String(q.id), q.question),
            category: q.category,
            subcategory: q.subcategory,
            prompt: q.question,
            selectedOption: choice,
            selectedAnswerText: q.options.find(option => option.key === choice)?.text,
            isCorrect: hit,
            answeredAt: selectedAt,
            timeSpentSeconds: elapsedSec,
          })
        } catch {}

        if (hit) {
          const timeBonus = calculateTimeBonus(selectedSeconds, MAX_SECONDS)
          const nextStreak = streak + 1

          // Multiplicador de dificuldade oficial do evento Porto vs Lisboa
          let diffMultiplier = 1.0
          if (eventId === 'porto-lisboa-duelo' || categorySlug === 'porto-vs-lisboa') {
            const d = Number(q.difficulty) || 3
            if (d >= 5) diffMultiplier = 1.5
            else if (d === 4) diffMultiplier = 1.25
            else diffMultiplier = 1.0
          }

          // Streak bónus a cada 3 acertos seguidos (+10% por streak ativo)
          let streakBonusPercent = 0
          if (nextStreak >= 3) {
            streakBonusPercent = Math.min(0.5, Math.floor(nextStreak / 3) * 0.1)
          }

          const basePoints = Math.round(q.points * diffMultiplier)
          const streakPoints = Math.round(basePoints * streakBonusPercent)
          const totalPointsAwarded = basePoints + streakPoints + timeBonus

          setScore((currentScore) => currentScore + totalPointsAwarded)
          setCorrectCount((current) => current + 1)
          setStreak(nextStreak)
          setCurrentStreak(nextStreak)
          setBestStreak((best) => Math.max(best, nextStreak))

          playCue('correct', selectedSeconds <= WARNING_TIME_THRESHOLD)
        } else {
          setStreak(0)
          setCurrentStreak(0)
          playCue('wrong')
        }

        if (!luna.blocked) speakHost(hit ? 'Resposta certa!' : 'Boa tentativa. Vamos à próxima.')
        setPhase('revealed')
        isLockingInRef.current = false
      }, MATCH_LOCK_MS)
    },
    [phase, q, selected, seconds, streak, playCue, setCurrentStreak, visualReady, luna.blocked, step, eventId, categorySlug, setIsFrozen]
  )

  const next = useCallback(() => {
    if (phase === 'revealed') advanceToNextOrFinish()
  }, [phase, advanceToNextOrFinish])

  // 9. TRANSIÇÃO RÁPIDA ENTRE PERGUNTAS: Avanço automático suave após revelação
  useEffect(() => {
    if (phase !== 'revealed') return

    const timer = setTimeout(() => {
      advanceToNextOrFinish()
    }, selected === q?.correct ? MATCH_CORRECT_HOLD_MS : MATCH_WRONG_HOLD_MS)

    return () => clearTimeout(timer)
  }, [phase, advanceToNextOrFinish, selected, q?.correct])

  // 7. REGRA ABSOLUTA QUANDO O TEMPO TERMINA:
  // Considerar ERRADA / NÃO RESPONDIDA. NÃO revelar correta. NÃO pintar de verde. NÃO mostrar explicação.
  const handleTimeout = useCallback(() => {
    if (phase !== 'answering' || !q || !visualReady || selected !== null || isLockingInRef.current || advancingStepRef.current === step || luna.blocked) {
      return
    }

    setIsFrozen(false)
    isLockingInRef.current = false

    try {
      recordedAnswersRef.current.push({
        questionId: String(q.id),
        categoryId: getCanonicalCategory(q.category, q.subcategory, String(q.id), q.question),
        category: q.category,
        subcategory: q.subcategory,
        prompt: q.question,
        selectedOption: '',
        isCorrect: false,
        answeredAt: Date.now(),
        timeSpentSeconds: 60,
        isTimeout: true,
      })
    } catch {}

    setStreak(0)
    setCurrentStreak(0)
    playCue('timeout')

    // Avanço direto e imediato para a pergunta seguinte de acordo com a lógica existente
    advanceToNextOrFinish()
  }, [phase, q, playCue, setCurrentStreak, advanceToNextOrFinish, setIsFrozen, visualReady, selected, step, luna.blocked])

  // Question Countdown Timer
  useEffect(() => {
    if (phase !== 'answering' || isFrozen || luna.blocked || selected !== null || !visualReady) {
      return
    }

    if (seconds <= 0) {
      handleTimeout()
      return
    }

    const timer = setTimeout(() => {
      if (isLockingInRef.current || advancingStepRef.current === step) return
      if (seconds <= 1) {
        handleTimeout()
        return
      }

      setSeconds((current) => current - 1)
    }, 1000)

    return () => clearTimeout(timer)
  }, [phase, isFrozen, luna.blocked, seconds, selected, handleTimeout, visualReady, step])

  const restart = () => {
    try {
      sessionStorage.removeItem(`ap_quiz_state_${gameId}`)
      localStorage.removeItem(`ap_quiz_state_${gameId}`)
    } catch {}
    recordedAnswersRef.current = []
    cancelReveal()
    stopCue()
    advancingStepRef.current = null
    eventInitDoneRef.current = false
    if (gameType === 'event') { router.replace('/eventos'); return }
    const nextGameId = safeRandomUUID()
    if (guestTrial) { router.replace(guestTrialUrl(nextGameId)); return }
    router.replace(
      `/jogar?cat=${encodeURIComponent(categorySlug)}&gameType=normal&game=${nextGameId}`
    )
    setQuizQuestions(
      createGameQuestions(
        categorySlug,
        subcategorySlug,
        difficultyParam,
        districtParam,
        cityParam,
        effectiveUserId,
        effectiveAnsweredIds
      )
    )
    setStep(0)
    setSelected(null)
    resetQuestionAids()
    setSeconds(60)
    setScore(0)
    setCorrectCount(0)
    setStreak(0)
    setBestStreak(0)
    setRewardOutcome(null)
    setRewardSyncError(null)
    setEventMatchOutcome(null)
    setSavingReward(false)
    setPhase('answering')
  }

  useEffect(() => {
    if (profile) {
      setUserProfile(profile)
      if (previousLevel === null) {
        setPreviousLevel(profile.level)
      }
    }
  }, [profile, previousLevel])

  const levelUpInfo =
    previousLevel !== null && userProfile && userProfile.level > previousLevel
      ? { from: previousLevel, to: userProfile.level }
      : undefined

  // Efeito de ciclo de vida da Arena
  useEffect(() => {
    if (activeArena) {
      logGameFlow('ARENA_LOAD', {
        arenaId: activeArena.id,
        arenaName: activeArena.name,
        assetPath: activeArena.assetPath,
      })
      logGameFlow('ARENA_READY', {
        arenaId: activeArena.id,
        arenaName: activeArena.name,
      })
    }
  }, [activeArena])

  const handleCompleteIntro = useCallback(() => {
    setShowCinematicIntro(false)
    if (activeArena && questions.length > 0) {
      logGameFlow('QUIZ_START', {
        gameId,
        categorySlug,
        arenaId: activeArena.id,
        totalQuestions: questions.length,
        firstQuestionPrompt: questions[0]?.question,
      })
    }
  }, [gameId, categorySlug, activeArena, questions])

  // SEÇÃO DE RENDERIZAÇÃO (TODOS OS HOOKS EXECUTADOS DE FORMA INCONDICIONAL)
  // 1. Aguarda apenas brevemente a resolução do estado de autenticação sem utilizador
  if (!authResolved && !user) {
    return null
  }

  // 🔒 BLOQUEIO DEFINITIVO DE CONVIDADO / NÃO AUTENTICADO
  if (!user && !guestTrial) {
    const currentTarget = typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/jogar'
    return <AuthWallView targetUrl={currentTarget} />
  }

  if (!eventReady) {
    return <div className="fixed inset-0 z-50 grid place-items-center bg-[#07120f] px-5 text-white">
      <div className="w-full max-w-sm rounded-3xl border border-amber-400/40 p-7 text-center bg-[#15221c] space-y-4">
        <p className="text-xs font-black tracking-widest text-amber-300">COROA DE PORTUGAL · TEMPORADA 01</p>
        <h2 className="text-xl font-black">{eventInitError ? 'Não foi possível entrar' : 'A preparar a arena'}</h2>
        <p className="text-sm text-slate-300">{eventInitError || 'A verificar a tua tentativa e a reservar as 10 perguntas oficiais.'}</p>
        {eventInitError && <button className="w-full rounded-xl bg-amber-400 px-4 py-3 text-slate-950 font-bold" onClick={()=>setEventInitRetry(n=>n+1)}>Tentar novamente</button>}
        <button className="w-full rounded-xl border border-white/20 px-4 py-3 font-bold" onClick={()=>router.replace('/eventos')}>Voltar ao evento</button>
      </div></div>
  }

  if(!questions.length) {
    return <div className="fixed inset-0 z-50 grid place-items-center bg-[#071326] px-5 text-white"><div className="w-full max-w-sm rounded-3xl border border-amber-400/40 p-7 text-center bg-[#141b30] space-y-4"><h2 className="text-xl font-black text-amber-200">Sem perguntas inéditas</h2><p className="text-sm text-slate-300">Não vamos repetir perguntas nem substituir este tema por outro. Escolhe outra categoria para continuar a jogar.</p><button className="w-full rounded-xl bg-amber-400 px-4 py-3 text-slate-950 font-bold" onClick={()=>router.replace('/jogar')}>Escolher outro desafio</button></div></div>
  }

  // 2.5 A processar e a registar resultado de partida oficial no servidor
  if (isFinalizingMatch) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-[#020614]/95 text-white backdrop-blur-2xl select-none">
        <div className="relative max-w-sm w-full rounded-3xl border border-amber-500/30 bg-slate-900/90 p-8 text-center space-y-5 shadow-2xl">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/40">
            <div className="h-8 w-8 rounded-full border-3 border-amber-400 border-t-transparent animate-spin" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-black uppercase text-white tracking-wider">
              A Concluir Partida
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              A registar o teu resultado oficial, pontos e classificação nacional...
            </p>
          </div>
        </div>
      </div>
    )
  }

  // 3. Fim de jogo: palco de resultados autónomo, sem scroll nem navegação global.
  if (phase === 'finished') {
    return (
      <ResultScreen
        result={result}
        guestTrial={guestTrial}
        gameId={gameId}
        onRestart={restart}
        categoryTitle={category?.name || 'Desafio Nacional'}
        categorySlug={districtParam ? 'o-meu-distrito' : cityParam ? 'cidade' : categorySlug}
        difficultyLabel={diffLevel >= 4 ? 'DIFÍCIL' : diffLevel === 3 ? 'MÉDIO' : 'NORMAL'}
        rewardOutcome={rewardOutcome}
        onGameEnd={processMatchCompletion}
        syncError={rewardSyncError}
        savingReward={savingReward}
        levelUpInfo={levelUpInfo}
        answers={recordedAnswersRef.current}
        onExit={handleAbandonSolo}
        gameType={gameType}
        eventId={eventId}
        eventSlug={eventSlug}
        arena={activeArena?.assetPath}
        eventOutcome={gameType === 'event' ? eventMatchOutcome : null}
      />
    )
  }

  const stateFor = (key: OptionKey): AnswerState => {
    if (phase === 'answering') {
      return 'idle'
    }
    if (key === q.correct) {
      return 'correct'
    }
    if (key === selected) {
      return 'wrong'
    }
    return 'muted'
  }

  const safeXp = guestTrial ? 0 : typeof profile?.xp === 'number' ? profile.xp : (typeof userProfile?.xp === 'number' ? userProfile.xp : 0)
  const levelInfo = calculateLevelProgress(safeXp)
  const playerLevel = guestTrial ? 1 : profile?.level || userProfile?.level || levelInfo?.currentLevel?.level || 1
  const playerProgressPercent = Math.min(100, Math.max(0, Math.round(levelInfo?.progressPercentage || 0)))

  const qPrompt = q?.question || q?.pergunta || ''
  const isLongQuestion = qPrompt.length > 120

  const questionDifficulty = Number(q.difficulty) || 3
  const answerFeedback = phase === 'revealed' ? selected === null ? 'timeout' : selected === q.correct ? 'correct' : 'wrong' : selected !== null ? 'locked' : 'idle'
  const timerState = selected !== null ? 'locked' : isFrozen ? 'frozen' : seconds <= WARNING_TIME_THRESHOLD ? 'urgent' : seconds <= 15 ? 'warning' : 'normal'
  const timeLabel = selected !== null ? 'Resposta bloqueada' : !visualReady ? 'Imagem a carregar' : isFrozen ? 'Congelado' : 'Tempo'

  return (
    <>
      {/* 0. INTRODUÇÃO CINEMATOGRÁFICA DA ARENA */}
      {showCinematicIntro && activeArena && (
        <ArenaCinematicIntro
          arena={activeArena}
          playerName={effectiveDisplayName}
          playerTier={`NÍVEL ${playerLevel}`}
          onComplete={handleCompleteIntro}
          onSkip={handleCompleteIntro}
        />
      )}

      <div className={matchStyles.shell} data-match-stage="pulso-da-nacao-v2" data-round-state={answerFeedback} data-visual={isVisualMode} style={getArenaPresentation(activeArena?.assetPath).style}>
        <ArenaAtmosphere path={activeArena?.assetPath} feedback={answerFeedback}/>
        <RoundSpectacle state={answerFeedback}/>
        <div className={matchStyles.console}>
          <header className={matchStyles.hud}>
            <img className={matchStyles.brand} src="/brand/logo.png" alt="Acorda Portugal" />
            <div className={matchStyles.player}>
              <div className={matchStyles.avatar}>
                <PlayerAvatar
                  profile={guestTrial ? null : profile || userProfile}
                  isCurrentUser={!guestTrial && Boolean(user?.uid)}
                  photoURL={guestTrial ? undefined : profile?.photoURL || user?.photoURL || undefined}
                  size="sm"
                  showBadge={false}
                  className="w-full h-full object-cover rounded-full"
                />
              </div>
              <div className={matchStyles.playerData}>
                <b>{effectiveDisplayName}</b>
                <small>{guestTrial ? 'Partida experimental' : `Nível ${playerLevel}`}</small>
                <div className={matchStyles.xpTrack} role="progressbar" aria-label="Progresso de nível" aria-valuenow={playerProgressPercent} aria-valuemin={0} aria-valuemax={100}>
                  <i style={{ width: `${playerProgressPercent}%` }} />
                </div>
              </div>
            </div>
            <div className={matchStyles.score}>
              <small>Pontuação</small>
              <b><Star aria-hidden="true" />{score.toLocaleString('pt-PT')}</b>
            </div>
          </header>

          <div className={matchStyles.progress} aria-label={`Pergunta ${step + 1} de ${total}`}>
            <span className={matchStyles.progressText}>Pergunta <strong>{String(step + 1).padStart(2, '0')}/{total}</strong></span>
            <div className={matchStyles.segments} aria-hidden="true">
              {Array.from({ length: total }, (_, index) => {
                const previous = recordedAnswersRef.current[index]
                const state = index < step ? previous ? previous.isCorrect ? 'correct' : 'wrong' : 'past'
                  : index === step ? phase === 'revealed' ? answerFeedback : 'current' : 'future'
                return <i key={index} data-state={state} />
              })}
            </div>
          </div>

          <main className={matchStyles.main}>
            <section className={matchStyles.questionZone} aria-label="Pergunta atual">
              <div className={cn(matchStyles.arenaHero, isVisualMode && matchStyles.visualHero)}>
                <div className={matchStyles.arenaDeck}>
                <div className={matchStyles.arenaTitle}>
                  <span className={matchStyles.eyebrow}>{gameType === 'event' ? 'Arena de evento' : `Arena · ${activeArena?.rarity || 'Oficial'}`}</span>
                  <b>{activeArena?.name || 'Arena Nacional'}</b>
                </div>
                <div className={matchStyles.timer} data-state={timerState} role="timer" aria-label={`${timeLabel}: ${seconds} segundos`} style={{ '--progress': `${Math.max(0, Math.min(100, seconds / MAX_SECONDS * 100))}%` } as React.CSSProperties}>
                  <div className={matchStyles.timerRing}>
                    <div className={matchStyles.timerCore}>
                      <strong>{seconds}</strong>
                      <small>{selected !== null ? 'Fixo' : isFrozen ? 'Gelo' : 'Seg'}</small>
                    </div>
                  </div>
                </div>
                </div>
                
              </div>
              {isVisualMode ? (
            <section className={cn(visualStyles.stage, matchStyles.visualQuestion)} aria-label="Desafio Visual">
              <div className={visualStyles.head}>
                <span>◉ DESAFIO VISUAL · OBSERVA A IMAGEM</span>
                <a className={visualStyles.credits} href="/visual/creditos.html" target="_blank" rel="noopener noreferrer">Créditos</a>
              </div>
              <div className={visualStyles.media}>
                {visualSrc && (
                  <img
                    key={visualKey}
                    src={visualSrc}
                    alt="Imagem a observar para responder ao desafio"
                    className={visualStyles.image}
                    style={{ visibility: visualStatus === 'ready' ? 'visible' : 'hidden' }}
                    onLoad={() => setVisualMedia({ key: visualKey, status: 'ready' })}
                    onError={() => setVisualMedia({ key: visualKey, status: 'error' })}
                    ref={node => {
                      if (node?.complete && node.naturalWidth > 0 && visualStatus === 'loading') {
                        setVisualMedia({ key: visualKey, status: 'ready' })
                      }
                    }}
                    fetchPriority="high"
                    loading="eager"
                  />
                )}
                {visualSrc && visualStatus === 'ready' && phase === 'answering' && selected === null && seconds > 0 && !luna.blocked && !isExitModalOpen && !selectedPreviewAid && <VisualZoom key={visualKey} src={visualSrc} seconds={seconds}/>}
                {visualStatus !== 'ready' && (
                  <div className={visualStyles.status} role="status">
                    {visualStatus === 'error' ? (
                      <><span>Não foi possível carregar a imagem. O tempo está em pausa.</span><button type="button" className={visualStyles.retry} onClick={() => setVisualRetry(n => n + 1)}>Tentar novamente</button></>
                    ) : <><span className="h-6 w-6 rounded-full border-2 border-emerald-300 border-t-transparent animate-spin" /><span>A carregar a imagem…</span></>}
                  </div>
                )}
              </div>
              <h1 className={visualStyles.prompt}>{qPrompt}</h1>
            </section>
              ) : (
                <div className={matchStyles.questionCard} data-feedback={answerFeedback} data-chaos={categorySlug==='modo-maluco'||categorySlug==='perguntas-idiotas'?'true':undefined}>
                  <StudioFrame/>
                  <div className={matchStyles.questionMeta}>
                    <span>{categorySlug === 'porto-vs-lisboa' || eventId === 'porto-lisboa-duelo' ? 'Porto × Lisboa' : (categorySlug==='modo-maluco'||categorySlug==='perguntas-idiotas')?'⚡ MODO MALUCO · CAOS TOTAL':category?.name || 'Cultura geral'}</span>
                    <span>{DIFFICULTY_NAMES[questionTier(questionDifficulty)-1]}{eventId === 'porto-lisboa-duelo' || categorySlug === 'porto-vs-lisboa' ? questionDifficulty >= 5 ? ' · 1,5×' : questionDifficulty === 4 ? ' · 1,25×' : ' · 1×' : gameType === 'normal' ? ' · +' + Math.round(60*difficultyFactor(questionDifficulty)) + ' XP' : ''}</span>
                  </div>
                  <div className={matchStyles.questionBody}>
                    {q.image && <img src={q.image} alt="Imagem da pergunta" />}
                    <h1 data-long={isLongQuestion}>{qPrompt}</h1>
                  </div>
                </div>
              )}
              <div className={matchStyles.feedback} data-state={answerFeedback} aria-live="polite">
                {phase === 'revealed' ? selected === q.correct ? <><CheckCircle2 /> Resposta certa!</> : selected === null ? <><Clock /> Tempo esgotado</> : <><XCircle /> Resposta incorreta</>
                  : !visualReady ? 'A aguardar a imagem' : isFrozen ? <><AidArtwork aidId="AID_004" className="w-5 h-5 object-contain" /> Tempo congelado (+15s)</> : selected !== null ? <><span className={matchStyles.lockDot}/> Resposta bloqueada · A revelar… <LockMeter/></> : null}
              </div>
            </section>

            <section className={matchStyles.controlZone} aria-label="Respostas e ajudas">
              {streak > 1 && <div className={matchStyles.answerHeading}><span className={matchStyles.streak}><Flame aria-hidden="true" /> {streak} acertos seguidos</span></div>}
              <div className={matchStyles.options} data-resolving={answerFeedback === 'locked'}>
                {q.options.map((option, idx) => {
                  const isEliminated = eliminatedOptions.includes(option.key)
                  const state = stateFor(option.key)
                  const optionKey = (['A', 'B', 'C', 'D'][idx] || option.key) as OptionKey
                  return (
                    <AnswerOption key={option.key} optionKey={optionKey} text={option.text}
                      state={state} disabled={phase !== 'answering' || selected !== null || !visualReady || luna.blocked}
                      eliminated={isEliminated} isSelected={selected === option.key}
                      publicVotePercent={publicVoteResults?.[idx]} onSelect={() => reveal(option.key)} />
                  )
                })}
              </div>
              {gameType === 'event' ? <div className={matchStyles.aidArea}><p className="text-center text-xs text-amber-200 font-semibold">Competição justa · Ajudas desativadas</p></div> : <div className={matchStyles.aidArea}>
                {(aidToast || luna.error) && <div className={matchStyles.toast} role="status">{luna.error || aidToast}</div>}
                <QuizPowerUpsBar
                  stockLuna={guestTrial ? 0 : luna.stock} lunaUsed={luna.used} onUseLuna={luna.open}
                  stock5050={guestTrial ? 0 : aidStocks.stock5050} stockFreeze={guestTrial ? 0 : aidStocks.stockFreeze} stockPublicVote={guestTrial ? 0 : aidStocks.stockPublicVote}
                  used5050={eliminatedOptions.length > 0} usedPublicVote={publicVoteResults !== null}
                  isFrozen={isFrozen} freezeTimeLeft={freezeTimeLeft} isProcessing={isHelpProcessing || luna.pending}
                  disabled={guestTrial || phase !== 'answering' || selected !== null || !visualReady || luna.blocked}
                  onUse5050={() => executeUseAid('5050')} onUseFreeze={() => executeUseAid('freeze')} onUsePublicVote={() => executeUseAid('publicVote')}
                />
                {guestTrial && <p className="text-center text-[10px] text-amber-200">Cria uma conta gratuita para desbloquear ajudas e guardar progresso.</p>}
              </div>}
            </section>
          </main>
          <footer className={matchStyles.footer}>
            <button type="button" className={matchStyles.action} onClick={() => setIsExitModalOpen(true)}>
              <ArrowLeft aria-hidden="true" /> Desistir
            </button>
            <div className={matchStyles.footerBrand}>
              <img src="/images/portuguese-royal-crest.jpg" alt="" />
              <span>Desafio<br />Nacional</span>
            </div>
            {phase === 'revealed' ? (
              <button type="button" className={matchStyles.action} data-primary="true" onClick={next}>
                {step + 1 >= total ? 'Ver resultados' : 'Próxima pergunta'} <ChevronRight aria-hidden="true" />
              </button>
            ) : (
              <button type="button" className={matchStyles.action} onClick={handleSkipQuestion} disabled={phase !== 'answering' || selected !== null || !visualReady || luna.blocked}>
                Passar pergunta <FastForward aria-hidden="true" />
              </button>
            )}
          </footer>
        </div>

        {luna.chooser && <CallChooser stocks={luna.stocks} pending={luna.pending} dialCancelable={luna.dialCancelable} openingId={luna.openingId} error={luna.error} onClose={luna.dismiss} onSelect={(id,live,withMicrophone)=>void luna.start(id,live,withMicrophone)}/>}
        {luna.session && <LunaCallModal session={luna.session} onClose={luna.close}/>}
        {/* MODAL DE CONFIRMAÇÃO DE DESISTÊNCIA */}
        {isExitModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
            <div className="relative w-full max-w-sm rounded-3xl border border-amber-400/50 bg-[#071433] p-6 text-center shadow-[0_0_30px_rgba(0,0,0,0.9)] space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-400/40">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <h3 className="font-display text-lg font-black uppercase text-white">
                Abandonar Partida?
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Se desistires agora, a partida será encerrada e regressarás à Central de Jogos.
              </p>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsExitModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-white/20 bg-white/10 text-xs font-bold text-white hover:bg-white/15 active:scale-95 transition cursor-pointer"
                >
                  Continuar
                </button>
                <button
                  type="button"
                  onClick={handleAbandonSolo}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white shadow-lg shadow-rose-600/30 active:scale-95 transition cursor-pointer"
                >
                  Desistir
                </button>
              </div>
            </div>
          </div>
        )}

        <QuestionReportModal
          isOpen={isReportModalOpen}
          onClose={() => setIsReportModalOpen(false)}
          questionId={q?.id ? Number(q.id) || 0 : 0}
          questionText={q?.question || q?.pergunta || ''}
          categoryName={category?.name}
          user={user ?? null}
        />

        {/* Modal de Confirmação / Pré-visualização da Ajuda */}
        {selectedPreviewAid && (
          <AidPreviewModal
            aid={CANONICAL_AIDS[selectedPreviewAid]}
            stock={
              selectedPreviewAid === '5050'
                ? aidStocks.stock5050
                : selectedPreviewAid === 'publicVote'
                  ? aidStocks.stockPublicVote
                  : aidStocks.stockFreeze
            }
            isOpen={selectedPreviewAid !== null}
            isProcessing={isHelpProcessing}
            onConfirm={handleConfirmUseAid}
            onClose={handleCancelAidPreview}
          />
        )}
      </div>
    </>
  )
}
