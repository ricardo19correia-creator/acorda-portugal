'use client'

import { AidArtwork } from '@/components/aid-artwork'
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Swords,
  Trophy,
  Copy,
  Check,
  Share2,
  ArrowLeft,
  Clock,
  Sparkles,
  Flame,
  Crown,
  AlertCircle,
  Coins,
  ChevronRight,
  Shield,
  Zap,
  Target,
  CheckCircle2,
  XCircle,
  HelpCircle,
  RotateCcw,
  User as UserIcon,
  Award,
  Lightbulb,
  MessageSquare,
  Lock,
  X,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react'
import { doc, updateDoc, arrayUnion, addDoc, collection, query, orderBy, limit, onSnapshot, serverTimestamp } from 'firebase/firestore'
import { db, auth } from '@/lib/firebase'
import { useAuth } from '@/components/auth-provider'
import { AuthWallView } from '@/components/auth-wall-modal'
import { useEconomy } from '@/context/economy-context'
import { useGameTheme } from '@/context/game-theme-context'
import {
  type DuelDocument,
  type DuelPlayerData,
  type DuelRewardResult,
  type DuelAnswerStatus,
  type DuelEmoteEvent,
  subscribeToDuel,
  submitDuelAnswer,
  claimDuelRewards,
  cleanMatchmakingQueue,
  requestDuelRematch,
  respondDuelRematch,
  sendDuelTaunt,
  sendDuelEmote,
  surrenderDuel,
  claimDuelTimeoutVictory,
} from '@/lib/duel'
import { TAUNT_PACKS, type TauntPack } from '@/data/tauntPacks'
import { DuelEmoteBubble, DuelEmotePicker, DuelEmoteQuickDock, DuelEmoteFloatingBar } from '@/components/duel-emote-system'
import { ProvocationBubble } from '@/components/ProvocationBubble'
import { playEmoteSound } from '@/lib/sound-engine'
import { type EmoteItem } from '@/src/data/emotes'
import { DuelMatchmakingModal } from '@/components/duel-matchmaking-modal'
import { GameExitControl } from '@/components/game-exit-modal'
import { setGlobalArenaMatchActive } from '@/lib/game-active-state'
import { PlayerAvatar } from '@/components/player-avatar'
import { useConsumablePowerUp, SHOP_CATALOG } from '@/lib/economy'
import { TITLE_SHOP_CATALOG } from '@/data/shopTitles'
import { getArenaById } from '@/data/shopArenas'
import { getTitleBadgeStyle } from '@/lib/cosmetics'
import { cleanQuestionPrompt } from '@/src/lib/cleanPrompt'

import { generateQuestionClue } from '@/lib/powerup-helpers'
import { QuizPowerUpsBar } from '@/components/quiz/quiz-powerups-bar'
import { AnswerOption, type AnswerState } from '@/components/quiz/answer-option'
import matchStyles from '@/components/quiz/match-arena.module.css'
import { ArenaAtmosphere } from '@/components/quiz/arena-vista'
import { getArenaPresentation } from '@/lib/arena-presentation'
import { StudioFrame } from '@/components/quiz/studio-frame'
import { usePresenterPrefetch } from '@/hooks/use-presenter-prefetch'
import { MatchPresenter } from '@/components/quiz/match-presenter'
import { RoundSpectacle, LockMeter } from '@/components/quiz/round-spectacle'
import { useMatchSoundscape } from '@/hooks/use-match-soundscape'
import { MATCH_LOCK_MS, DUEL_REVEAL_HOLD_MS } from '@/lib/match-presentation'
import {
  CANONICAL_AIDS,
  type AidType,
} from '@/lib/aid-service'
import { useLunaCall } from '@/hooks/use-luna-call'
import { LunaCallModal } from '@/components/quiz/luna-call-modal'
import { CallChooser } from '@/components/quiz/call-directory'
import { useGameAids } from '@/hooks/use-game-aids'
import { AidPreviewModal } from '@/components/quiz/aid-preview-modal'
import {
  QUESTION_TIME_SECONDS,
  WARNING_TIME_THRESHOLD,
  calculateTimePercentage,
} from '@/config/quiz'
import { cn } from '@/lib/utils'
import { DuelResultScreen } from '@/components/quiz/duel-result-screen'

const QUESTION_TIME_LIMIT = QUESTION_TIME_SECONDS

interface AnswerFeedback {
  status: DuelAnswerStatus
  message: string
  selectedKey: 'A' | 'B' | 'C' | 'D' | null
  correctKey: 'A' | 'B' | 'C' | 'D'
}

export function DuelArena({
  duelId,
  onDuelChange,
  onArenaLoaded,
}: {
  duelId: string
  onDuelChange?: (newDuelId: string) => void
  onArenaLoaded?: (arenaImage: string) => void
}) {
  const router = useRouter()
  const { user, profile, authResolved } = useAuth()
  const { addCoins, deductCoins } = useEconomy()
  const { streakEffectId } = useGameTheme()

  // Sinalizar partida ativa de duelo para desligar o vídeo global
  useEffect(() => {
    setGlobalArenaMatchActive(true)
    return () => {
      setGlobalArenaMatchActive(false)
    }
  }, [])

  // Bloqueio Absoluto: Redirecionar se não autenticado
  useEffect(() => {
    if (authResolved && !user && !auth?.currentUser) {
      router.replace('/entrar?redirect=%2Fjogar%2Fduelo')
    }
  }, [authResolved, user, router])

  const currentPlayer = useMemo(() => {
    return {
      uid: user?.uid || profile?.uid || '',
      displayName: profile?.displayName || user?.displayName || 'Jogador',
      photoURL: profile?.photoURL || user?.photoURL || null,
    }
  }, [user, profile])

  const [duel, setDuel] = useState<DuelDocument | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [matchmakingModalOpen, setMatchmakingModalOpen] = useState(false)

  // Question answering & feedback state
  const [localSelectedOption, setSelectedOption] = useState<'A' | 'B' | 'C' | 'D' | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [timeLeft, setTimeLeft] = useState(QUESTION_TIME_LIMIT)
  const [questionStartTime, setQuestionStartTime] = useState<number>(Date.now())
  const [localFeedback, setFeedback] = useState<AnswerFeedback | null>(null)

  // Power-Ups & Game State
  const [isSurrenderModalOpen, setIsSurrenderModalOpen] = useState(false)
  const [isSurrendering, setIsSurrendering] = useState(false)



  // Reward state
  const [claimedReward, setClaimedReward] = useState<DuelRewardResult | null>(null)
  const [isClaimingReward, setIsClaimingReward] = useState(false)
  const [claimRewardError, setClaimRewardError] = useState<string | null>(null)

  // Rematch action state
  const [rematchLoading, setRematchLoading] = useState(false)

  // Emotes & Quick Reactions System State (Bi-directional Network Synchronization)
  const [tauntModalOpen, setTauntModalOpen] = useState(false)
  const [tauntCooldown, setTauntCooldown] = useState(0)
  const [playerReaction, setPlayerReaction] = useState<{ message: string; timestamp: number } | null>(null)
  const [opponentReaction, setOpponentReaction] = useState<{ message: string; timestamp: number } | null>(null)
  const [activeEmote, setActiveEmote] = useState<{ senderId: string; emoji: string; label: string; text: string; timestamp: number } | null>(null)
  const lastProcessedEmoteId = useRef<string>('')
  const lastProcessedReactionDocId = useRef<string>('')
  const [unlockedTaunts, setUnlockedTaunts] = useState<string[]>(['pack_basico'])

  // Load user unlocked taunts and equipped emotes
  useEffect(() => {
    try {
      const userTaunts: string[] = (profile as any)?.inventory?.taunts || []
      const localTaunts = localStorage.getItem('user_inventory_taunts')
      let parsedLocal: string[] = []
      if (localTaunts) {
        try {
          parsedLocal = JSON.parse(localTaunts)
        } catch (e) {}
      }
      const combined = Array.from(new Set(['pack_basico', ...userTaunts, ...parsedLocal]))
      setUnlockedTaunts(combined)
    } catch (e) {}
  }, [profile])

  // Anti-spam 2-second cooldown timer
  useEffect(() => {
    if (tauntCooldown <= 0) return
    const timer = setInterval(() => {
      setTauntCooldown((prev) => Math.max(0, prev - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [tauntCooldown])

  // Real-time Bi-directional Emote & Reaction Synchronization (Creator <-> Guest via document)
  useEffect(() => {
    const rawReaction = duel?.lastEmote || (duel as any)?.lastReaction || (duel?.lastTaunt ? {
      id: `taunt_${duel.lastTaunt.timestamp}`,
      senderId: duel.lastTaunt.senderId,
      senderName: duel.lastTaunt.senderName,
      text: duel.lastTaunt.text,
      label: duel.lastTaunt.text,
      emoji: '💬',
      timestamp: duel.lastTaunt.timestamp,
    } : null)

    if (!rawReaction) return

    const reactionKey = (rawReaction as any).id || `${rawReaction.senderId}_${rawReaction.timestamp}`
    if (reactionKey === lastProcessedEmoteId.current) return
    lastProcessedEmoteId.current = reactionKey

    const myUid = currentPlayer.uid || user?.uid
    const isFromMe = rawReaction.senderId === myUid
    const displayMsg = rawReaction.text || (rawReaction.emoji ? `${rawReaction.emoji} ${rawReaction.label || ''}` : rawReaction.label) || 'Reação'

    const emoteObj = {
      senderId: rawReaction.senderId,
      emoji: rawReaction.emoji || '💬',
      label: rawReaction.label || rawReaction.text,
      text: rawReaction.text,
      timestamp: rawReaction.timestamp,
    }

    setActiveEmote(emoteObj)

    if (isFromMe) {
      setPlayerReaction({ message: displayMsg, timestamp: rawReaction.timestamp })
      const timer = setTimeout(() => {
        setPlayerReaction(null)
        setActiveEmote(null)
      }, 3500)
      return () => clearTimeout(timer)
    } else {
      playEmoteSound(rawReaction.label || rawReaction.text)
      setOpponentReaction({ message: displayMsg, timestamp: rawReaction.timestamp })
      const timer = setTimeout(() => {
        setOpponentReaction(null)
        setActiveEmote(null)
      }, 3500)
      return () => clearTimeout(timer)
    }
  }, [duel?.lastEmote, (duel as any)?.lastReaction, duel?.lastTaunt, currentPlayer.uid, user?.uid])

  // Sub-coleção em tempo real Firestore (gameRooms/${duelId}/reactions e duels/${duelId}/reactions)
  useEffect(() => {
    if (!duelId) return
    let unsub1: (() => void) | undefined
    let unsub2: (() => void) | undefined

    try {
      const q1 = query(
        collection(db, `gameRooms/${duelId}/reactions`),
        orderBy('timestamp', 'desc'),
        limit(1)
      )
      unsub1 = onSnapshot(q1, (snap) => {
        if (!snap.empty) {
          const docData = snap.docs[0].data()
          const docId = snap.docs[0].id
          if (docId === lastProcessedReactionDocId.current) return
          lastProcessedReactionDocId.current = docId

          const myUid = currentPlayer.uid || user?.uid
          const isFromMe = docData.senderId === myUid
          const msg = docData.message || 'Reação'

          if (isFromMe) {
            setPlayerReaction({ message: msg, timestamp: Date.now() })
            setTimeout(() => setPlayerReaction(null), 3500)
          } else {
            playEmoteSound(msg)
            setOpponentReaction({ message: msg, timestamp: Date.now() })
            setTimeout(() => setOpponentReaction(null), 3500)
          }
        }
      }, () => {})
    } catch {}

    try {
      const q2 = query(
        collection(db, `duels/${duelId}/reactions`),
        orderBy('timestamp', 'desc'),
        limit(1)
      )
      unsub2 = onSnapshot(q2, (snap) => {
        if (!snap.empty) {
          const docData = snap.docs[0].data()
          const docId = snap.docs[0].id
          if (docId === lastProcessedReactionDocId.current) return
          lastProcessedReactionDocId.current = docId

          const myUid = currentPlayer.uid || user?.uid
          const isFromMe = docData.senderId === myUid
          const msg = docData.message || 'Reação'

          if (isFromMe) {
            setPlayerReaction({ message: msg, timestamp: Date.now() })
            setTimeout(() => setPlayerReaction(null), 3500)
          } else {
            playEmoteSound(msg)
            setOpponentReaction({ message: msg, timestamp: Date.now() })
            setTimeout(() => setOpponentReaction(null), 3500)
          }
        }
      }, () => {})
    } catch {}

    return () => {
      if (unsub1) unsub1()
      if (unsub2) unsub2()
    }
  }, [duelId, currentPlayer.uid, user?.uid])

  // Handle sending an Emote
  const handleSendEmote = async (emote: EmoteItem) => {
    if (tauntCooldown > 0 || !duelId) return
    setTauntCooldown(3)
    setTauntModalOpen(false)

    // Immediate local feedback & audio chime
    playEmoteSound(emote.label)
    const now = Date.now()
    const uniqueLocalId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `local_${now}`
    lastProcessedEmoteId.current = uniqueLocalId

    const msg = emote.text || `${emote.emoji} ${emote.label}`
    setPlayerReaction({ message: msg, timestamp: now })
    setActiveEmote({
      senderId: currentPlayer.uid,
      emoji: emote.emoji,
      label: emote.label,
      text: emote.text,
      timestamp: now,
    })

    setTimeout(() => {
      setPlayerReaction(null)
      setActiveEmote(null)
    }, 3500)

    // 1. Direct Realtime Broadcast to Duel opponent on Firestore doc
    await sendDuelEmote(duelId, currentPlayer.uid, currentPlayer.displayName, emote.id, emote.text)

    // 2. Write to subcollection gameRooms/${duelId}/reactions for multi-layer redundancy
    try {
      addDoc(collection(db, `gameRooms/${duelId}/reactions`), {
        senderId: currentPlayer.uid,
        message: msg,
        timestamp: serverTimestamp(),
      }).catch(() => {})
    } catch {}

    // 3. Write to subcollection duels/${duelId}/reactions
    try {
      addDoc(collection(db, `duels/${duelId}/reactions`), {
        senderId: currentPlayer.uid,
        message: msg,
        timestamp: serverTimestamp(),
      }).catch(() => {})
    } catch {}

    // Optional API rate-limit validation in background
    try {
      fetch('/api/duel/emote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          duelId,
          senderId: currentPlayer.uid,
          senderName: currentPlayer.displayName,
          emoteId: emote.id,
        }),
      }).catch(() => {})
    } catch {}
  }

  // Handle sending a taunt (legacy fallback)
  const handleSendTaunt = async (tauntText: string) => {
    if (tauntCooldown > 0 || !duelId) return
    setTauntCooldown(2)
    setTauntModalOpen(false)
    await sendDuelTaunt(duelId, currentPlayer.uid, currentPlayer.displayName, tauntText)
  }

  // Handle buying a taunt pack directly
  const handleBuyTauntPack = async (pack: TauntPack) => {
    const buyerUid = auth.currentUser?.uid
    if (!buyerUid) return
    const deductSuccess = await deductCoins(pack.price, `Compra: Pack ${pack.name}`)
    if (auth.currentUser?.uid !== buyerUid) return
    if (!deductSuccess) {
      alert(`Saldo de € Acorda insuficiente!`)
      return
    }

    const newUnlocked = Array.from(new Set([...unlockedTaunts, pack.id]))
    setUnlockedTaunts(newUnlocked)
    localStorage.setItem('user_inventory_taunts', JSON.stringify(newUnlocked))

    if (auth.currentUser?.uid === buyerUid) {
      try {
        await updateDoc(doc(db, 'users', buyerUid), {
          'inventory.taunts': arrayUnion(pack.id),
        })
      } catch (e) {
        console.error(e)
      }
    }

    window.dispatchEvent(new Event('inventory_updated'))
  }

  const timerRef = useRef<NodeJS.Timeout | null>(null)

  // 1. Limpar fila e subscrever ao documento do Duelo
  useEffect(() => {
    if (!duelId) return

    console.log('[DUEL PAGE LOAD] duelId:', duelId, 'AUTH UID:', currentPlayer.uid)

    if (currentPlayer.uid) {
      cleanMatchmakingQueue(currentPlayer.uid).catch(() => {})
    }

    setLoading(true)
    const unsubscribe = subscribeToDuel(duelId, (updatedDuel) => {
      setLoading(false)
      if (!updatedDuel) {
        console.warn('[DUEL NOT FOUND] duelId:', duelId)
        setErrorMsg('Duelo não encontrado ou expirou.')
        return
      }
      console.log(
        '[DUEL SYNC]',
        updatedDuel.id,
        'status:',
        updatedDuel.status,
        'playerA_Q:',
        updatedDuel.playerA?.currentQuestionIndex,
        'playerB_Q:',
        updatedDuel.playerB?.currentQuestionIndex,
      )
      setDuel(updatedDuel)

      if (onArenaLoaded) {
        const resolvedArena = getArenaById(updatedDuel.arenaId || updatedDuel.arenaImage || 'arena_terreiro_dourado')
        onArenaLoaded(resolvedArena as any)
      }

      // Se a revanche foi aceite, redirecionar ambos os jogadores para o novo duelo
      if (updatedDuel.rematch?.status === 'accepted' && updatedDuel.rematch.newDuelId) {
        if (updatedDuel.rematch.newDuelId !== duelId) {
          console.log('[REMATCH ACCEPTED] Redirecionando para novo duelId:', updatedDuel.rematch.newDuelId)
          if (onDuelChange) {
            onDuelChange(updatedDuel.rematch.newDuelId)
          } else {
            router.push(`/jogar/duelo?id=${updatedDuel.rematch.newDuelId}`)
          }
        }
      }
    })

    return () => unsubscribe()
  }, [duelId, currentPlayer.uid, router, onDuelChange])

  // Identificar papel do jogador atual (Player A ou Player B)
  const me = useMemo<DuelPlayerData | null>(() => {
    if (!duel || !currentPlayer.uid) return null
    if (duel.playerA?.uid === currentPlayer.uid) return duel.playerA
    if (duel.playerB && duel.playerB.uid === currentPlayer.uid) return duel.playerB
    return null
  }, [duel, currentPlayer.uid])

  const opponent = useMemo<DuelPlayerData | null>(() => {
    if (!duel || !currentPlayer.uid) return null
    if (duel.playerA?.uid === currentPlayer.uid) return duel.playerB || null
    return duel.playerA || null
  }, [duel, currentPlayer.uid])

  const currentArenaDef = useMemo(() => {
    return getArenaById(duel?.arenaId || duel?.arenaImage || 'arena_terreiro_dourado')
  }, [duel?.arenaId, duel?.arenaImage])

  // Both devices render the same committed round and immutable question/options.
  const currentQIndex = duel?.roundIndex ?? me?.currentQuestionIndex ?? 0
  const currentQuestion = duel?.questions ? duel.questions[currentQIndex] : null
  usePresenterPrefetch(currentQuestion?.question, duel?.questions?.[currentQIndex+1]?.question, currentQIndex)
  const isFinishedForMe = me ? me.finished || currentQIndex >= (duel?.questions?.length || 10) : false
  // The committed answer also keeps the round locked after a page reload.
  const committedAnswer = me?.answers.find(a => a.questionIndex === currentQIndex)
  const waitingForOpponent = typeof duel?.roundIndex === 'number' && Boolean(committedAnswer)
  const opponentAnswered = typeof duel?.roundIndex === 'number' && Boolean(opponent?.answers.some(a => a.questionIndex === currentQIndex))
  const selectedOption = committedAnswer ? committedAnswer.selectedOption : localSelectedOption
  const feedback: AnswerFeedback | null = committedAnswer && currentQuestion ? {
    status: committedAnswer.status,
    message: committedAnswer.status === 'CORRECT' ? 'CORRETO' : committedAnswer.status === 'WRONG' ? 'ERRADO' : 'TEMPO ESGOTADO',
    selectedKey: committedAnswer.selectedOption,
    correctKey: currentQuestion.correct,
  } : localFeedback

  const activeQuestionIndexRef = useRef<number>(-1)
  const pendingAnswerRef = useRef<number | null>(null)
  const duelMountedRef = useRef(false)
  useEffect(() => {
    duelMountedRef.current = true
    return () => { duelMountedRef.current = false; pendingAnswerRef.current = null }
  }, [])

  // Hook Unificado de Ajudas (SSOT Canónico partilhado com modo Solo)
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
  } = useGameAids({
    gameMode: 'duel',
    duelId: duel?.id,
    currentQuestion,
    disabled: feedback !== null || isSubmitting || timeLeft <= 0,
    onFreezeApplied: (bonus) => {
      setTimeLeft((prev) => Math.min(QUESTION_TIME_LIMIT + 15, prev + bonus))
    },
  })

  const luna = useLunaCall(user?.uid,'duel',duel?.id,currentQIndex,currentQuestion, feedback===null && !isSubmitting && selectedOption===null && !isFrozen && timeLeft>0 && !isFinishedForMe)
  useEffect(() => {
    if (duel?.status !== 'playing' && duel?.status !== 'matched') pendingAnswerRef.current = null
  }, [duel?.status])
  const { playCue, stopCue } = useMatchSoundscape(Boolean(currentQuestion) && !isFinishedForMe && (duel?.status === 'playing' || duel?.status === 'matched'), luna.blocked ? 'quiet' : feedback !== null ? 'revealed' : selectedOption !== null || isSubmitting ? 'locking' : timeLeft <= WARNING_TIME_THRESHOLD && !isFrozen ? 'urgent' : 'thinking')

  // 2. Reset local presentation only when the shared round advances.
  useEffect(() => {
    if (isFinishedForMe) return

    if (activeQuestionIndexRef.current !== currentQIndex) {
      activeQuestionIndexRef.current = currentQIndex
      pendingAnswerRef.current = null
      setSelectedOption(null)
      setFeedback(null)
      setIsSubmitting(false)
      resetQuestionAids()
      setQuestionStartTime(me?.questionStartedAt ?? Date.now())
      setTimeLeft(QUESTION_TIME_LIMIT)
    }
  }, [currentQIndex, isFinishedForMe, resetQuestionAids, me?.questionStartedAt])

  useEffect(() => {
    if (waitingForOpponent && committedAnswer && me?.questionDeadline) {
      setTimeLeft(Math.max(0, Math.min(QUESTION_TIME_LIMIT + 15,
        Math.round((me.questionDeadline - committedAnswer.answeredAt) / 1000))))
    }
  }, [waitingForOpponent, committedAnswer?.answeredAt, me?.questionDeadline])

  // Handlers legados / atalhos diretos com execução imediata
  const handleUse5050 = () => executeUseAid('5050')
  const handleUseFreeze = () => executeUseAid('freeze')
  const handleUsePublicVote = () => executeUseAid('publicVote')

  // 3. Temporizador de 60 Segundos 100% Sincronizado e Ancorado no Prazo Real (Deadline)
  const computeTimeLeft = useCallback(() => {
    if (isFrozen) return timeLeft
    if (me?.questionDeadline && typeof me.questionDeadline === 'number') {
      const remainingSeconds = Math.max(0, Math.round((me.questionDeadline - Date.now()) / 1000))
      return remainingSeconds
    }
    return QUESTION_TIME_LIMIT
  }, [me?.questionDeadline, isFrozen, timeLeft])

  useEffect(() => {
    const isPlaying = duel?.status === 'playing' || duel?.status === 'matched'
    if (!isPlaying || isFinishedForMe || !currentQuestion || feedback !== null || isFrozen || luna.blocked || isSubmitting || selectedOption !== null || pendingAnswerRef.current !== null) {
      if (timerRef.current) {
        clearInterval(timerRef.current)
        timerRef.current = null
      }
      return
    }

    // Atualização imediata baseada no deadline
    const initialRemaining = computeTimeLeft()
    setTimeLeft(initialRemaining)
    if (initialRemaining <= 0) {
      handleTimeOut()
      return
    }

    const interval = setInterval(() => {
      if (feedback !== null || isFrozen || pendingAnswerRef.current !== null) return

      const remaining = computeTimeLeft()
      setTimeLeft(remaining)

      if (remaining <= 0) {
        clearInterval(interval)
        timerRef.current = null
        handleTimeOut()
      }
    }, 500)

    timerRef.current = interval

    // Reatividade imediata ao focar na janela ou voltar da aba em background
    const handleFocus = () => {
      if (!isFinishedForMe && !isFrozen && feedback === null && pendingAnswerRef.current === null) {
        const remaining = computeTimeLeft()
        setTimeLeft(remaining)
        if (remaining <= 0) {
          handleTimeOut()
        }
      }
    }

    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleFocus)

    return () => {
      clearInterval(interval)
      timerRef.current = null
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleFocus)
    }
  }, [duel?.status, isFinishedForMe, currentQIndex, feedback, isFrozen, luna.blocked, isSubmitting, selectedOption, computeTimeLeft])


  // The pending question token blocks duplicate taps and a concurrent timeout.
  const isPendingQuestion = (index: number) => duelMountedRef.current && activeQuestionIndexRef.current === index && pendingAnswerRef.current === index
  const releaseFailedAnswer = (index: number) => {
    if (!isPendingQuestion(index)) return
    pendingAnswerRef.current = null
    stopCue()
    setIsSubmitting(false)
    setFeedback(null)
    setSelectedOption(null)
  }
  const handleTimeOut = async () => {
    if (committedAnswer || luna.blocked || isSubmitting || pendingAnswerRef.current !== null || !currentPlayer.uid || !duel || !currentQuestion) return
    const index = currentQIndex
    pendingAnswerRef.current = index
    setIsSubmitting(true)
    setSelectedOption(null)
    playCue('timeout')
    // TIMEOUT never reveals the answer. Wait only for the existing transaction.
    setFeedback({ status: 'TIMEOUT', message: 'TEMPO ESGOTADO', selectedKey: null, correctKey: currentQuestion.correct })
    try {
      await submitDuelAnswer(duel.id, currentPlayer.uid, index, null, 60)
    } catch (e) {
      console.error('Erro ao submeter timeout:', e)
      releaseFailedAnswer(index)
    }
  }

  const handleSelectOption = async (optionKey: 'A' | 'B' | 'C' | 'D') => {
    if (committedAnswer || luna.blocked || selectedOption !== null || isSubmitting || pendingAnswerRef.current !== null || timeLeft <= 0 || !currentPlayer.uid || !duel || !currentQuestion) return
    const index = currentQIndex
    const timeSpent = Math.max(1, Math.round((Date.now() - (me?.questionStartedAt ?? questionStartTime)) / 1000))
    const lastSecond = timeLeft <= WARNING_TIME_THRESHOLD
    const isCorrect = optionKey === currentQuestion.correct
    // Capture the tap synchronously. Presentation never inflates the tie-break time.
    pendingAnswerRef.current = index
    setSelectedOption(optionKey)
    setIsSubmitting(true)
    playCue('lock')
    await new Promise<void>(resolve => setTimeout(resolve, MATCH_LOCK_MS))
    if (!isPendingQuestion(index)) return
    setFeedback({ status: isCorrect ? 'CORRECT' : 'WRONG', message: isCorrect ? 'CORRETO' : 'ERRADO', selectedKey: optionKey, correctKey: currentQuestion.correct })
    playCue(isCorrect ? 'correct' : 'wrong', lastSecond)
    // The following short reveal fits inside the existing network grace. The next
    // question's shared clock starts only when both answers are committed.
    await new Promise<void>(resolve => setTimeout(resolve, DUEL_REVEAL_HOLD_MS))
    if (!isPendingQuestion(index)) return
    try {
      await submitDuelAnswer(duel.id, currentPlayer.uid, index, optionKey, timeSpent)
      // Do not reset the old question after the subscriber has delivered the next one.
    } catch (e) {
      console.error('Erro ao submeter resposta:', e)
      releaseFailedAnswer(index)
    }
  }

  // Rematch request handler (Player initiating)
  const handleRequestRematch = async () => {
    if (!duel || !currentPlayer.uid || !opponent || rematchLoading) return
    setRematchLoading(true)
    try {
      await requestDuelRematch(duel.id, currentPlayer, opponent.uid)
    } catch (err) {
      console.error('Erro ao pedir revanche:', err)
    } finally {
      setRematchLoading(false)
    }
  }

  // Rematch response handlers (Player responding)
  const handleAcceptRematch = async () => {
    if (!duel || !currentPlayer.uid || rematchLoading) return
    setRematchLoading(true)
    try {
      const res = await respondDuelRematch(duel.id, true, currentPlayer)
      if (res.newDuelId) {
        if (onDuelChange) {
          onDuelChange(res.newDuelId)
        } else {
          router.push(`/jogar/duelo?id=${res.newDuelId}`)
        }
      }
    } catch (err) {
      console.error('Erro ao aceitar revanche:', err)
    } finally {
      setRematchLoading(false)
    }
  }

  const handleDeclineRematch = async () => {
    if (!duel || !currentPlayer.uid || rematchLoading) return
    setRematchLoading(true)
    try {
      await respondDuelRematch(duel.id, false, currentPlayer)
    } catch (err) {
      console.error('Erro ao recusar revanche:', err)
    } finally {
      setRematchLoading(false)
    }
  }

  useEffect(() => {
    if (!currentPlayer.uid || !duelId || !['playing','matched'].includes(duel?.status || '')) return
    let busy=false
    const heartbeat=async()=>{
      if(busy)return
      busy=true
      try {
        const token=await auth.currentUser?.getIdToken()
        if(token) await fetch('/api/duel/cancel',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({duelId,action:'heartbeat'})})
      } catch {} finally {busy=false}
    }
    void heartbeat()
    const timer=setInterval(heartbeat,3000)
    return ()=>clearInterval(timer)
  },[duelId,currentPlayer.uid,duel?.status])

  const handleConfirmSurrender = async () => {
    if (isSurrendering) return
    setIsSurrendering(true)
    try {
      const token=await auth.currentUser?.getIdToken()
      if(!token)throw new Error('Sessão inválida')
      const response=await fetch('/api/duel/cancel',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({duelId,action:'surrender'})})
      if(!response.ok || !(await response.json()).ok)throw new Error('Não foi possível registar a desistência')
      await claimDuelRewards(duelId,currentPlayer.uid).catch(()=>{})
      window.speechSynthesis?.cancel()
      setIsSurrenderModalOpen(false)
      setGlobalArenaMatchActive(false)
      router.push('/jogar')
    } catch(e) { alert('Não foi possível confirmar a desistência. Tenta novamente.') }
    finally {setIsSurrendering(false)}
  }

  // Prevenção de saída/fecho de janela acidental durante duelo ativo
  useEffect(() => {
    if (!duel || duel.status === 'finished') return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [duel?.status])

  const handleSurrenderAndExit = () => {
    setIsSurrenderModalOpen(true)
  }

  const handleCancelWaitingAndExit = async () => {
    if (duelId && currentPlayer.uid) {
      try {
        await cleanMatchmakingQueue(currentPlayer.uid)
      } catch (e) {}
    }
    setGlobalArenaMatchActive(false)
    router.push('/jogar')
  }

  // Claim rewards when finished
  const handleClaimRewards = useCallback(async () => {
    if (!duel || duel.status !== 'finished' || !currentPlayer.uid) return
    setIsClaimingReward(true)
    setClaimRewardError(null)
    try {
      const res = await claimDuelRewards(duel.id, currentPlayer.uid)
      setClaimedReward(res)
    } catch (e: any) {
      console.error('Erro ao resgatar recompensas:', e)
      setClaimRewardError(e?.message || 'Falha ao sincronizar recompensas da partida.')
    } finally {
      setIsClaimingReward(false)
    }
  }, [duel, currentPlayer.uid])

  useEffect(() => {
    if (
      duel?.status === 'finished' &&
      currentPlayer.uid &&
      !claimedReward &&
      !isClaimingReward &&
      !claimRewardError
    ) {
      handleClaimRewards()
    }
  }, [duel?.status, currentPlayer.uid, claimedReward, isClaimingReward, claimRewardError, handleClaimRewards])

  const copyCode = () => {
    if (!duel) return
    navigator.clipboard.writeText(duel.code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const shareLink = () => {
    if (!duel) return
    const url = `${window.location.origin}/jogar/duelo?id=${duel.id}`
    if (navigator.share) {
      navigator.share({
        title: 'Partida Multiplayer no Acorda Portugal',
        text: `Desafio-te para um duelo de conhecimento sobre Portugal! Código: ${duel.code}`,
        url,
      }).catch(() => {})
    } else {
      navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  // =========================================================
  // RENDER: LOADING OR ERROR
  // =========================================================
  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center px-4">
        <div className="h-12 w-12 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
        <p className="mt-4 font-display text-lg font-bold text-foreground">
          A ligar à arena de duelo...
        </p>
        <p className="text-xs text-muted-foreground">Sincronizando com o servidor.</p>
      </div>
    )
  }

  if (authResolved && !user && !auth?.currentUser) {
    const currentTarget = typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/jogar/duelo'
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center px-4">
        <AuthWallView targetUrl={currentTarget} />
      </div>
    )
  }

  if (errorMsg || !duel) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center px-4">
        <AlertCircle className="h-12 w-12 text-flag-red" />
        <h2 className="mt-4 font-display text-2xl font-black text-foreground">
          {errorMsg || 'Duelo indisponível'}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground max-w-md">
          O código pode estar incorreto ou o duelo já terminou.
        </p>
        <Link
          href="/jogar"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 font-display text-sm font-bold uppercase tracking-wider text-primary-foreground hover:brightness-110 transition"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar à Central de Jogo
        </Link>
      </div>
    )
  }

  // =========================================================
  // RENDER 1: WAITING ROOM (Status: 'waiting')
  // =========================================================
  if (duel.status === 'waiting') {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
        <div className="relative overflow-hidden rounded-4xl border border-gold/40 bg-card/85 p-6 sm:p-10 backdrop-blur-2xl shadow-2xl text-center">
          <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-gold/15 blur-3xl animate-pulse-glow" />
          <div className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-primary/20 blur-3xl" />

          <div className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-3.5 py-1.5 text-xs font-black uppercase tracking-widest text-gold">
            <Swords className="h-4 w-4" />
            Sala Multiplayer
          </div>

          <h2 className="mt-4 font-display text-3xl sm:text-4xl font-black uppercase text-foreground">
            À Espera do Adversário
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-muted-foreground">
            Partilha o código abaixo com outro jogador (ou entra no teu telemóvel com outra conta).
          </p>

          {/* Big Duel Code Display */}
          <div className="mt-8 rounded-3xl border border-white/15 bg-black/40 p-6 backdrop-blur-md">
            <p className="text-[0.68rem] font-black uppercase tracking-[0.2em] text-muted-foreground">
              Código de Acesso ao Duelo
            </p>
            <div className="mt-2 flex items-center justify-center gap-3">
              <span className="font-mono text-4xl sm:text-5xl font-black tracking-wider text-gold">
                {duel.code}
              </span>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={copyCode}
                className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2.5 font-display text-xs font-black uppercase tracking-wider text-black hover:brightness-110 shadow-lg shadow-gold/20 transition cursor-pointer"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? 'Código Copiado!' : 'Copiar Código'}</span>
              </button>

              <button
                onClick={shareLink}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 font-display text-xs font-black uppercase tracking-wider text-foreground hover:bg-white/20 transition cursor-pointer"
              >
                <Share2 className="h-4 w-4 text-primary" />
                <span>Partilhar Link</span>
              </button>
            </div>
          </div>

          {/* Radar Animation */}
          <div className="mt-8 flex flex-col items-center">
            <div className="relative grid h-16 w-16 place-items-center">
              <div className="absolute inset-0 rounded-full border border-primary/40 animate-ping opacity-60" />
              <div className="absolute inset-2 rounded-full border border-gold/40 animate-pulse" />
              <Swords className="h-7 w-7 text-primary" />
            </div>
            <p className="mt-3 text-xs font-bold text-muted-foreground">
              A procurar ligação em tempo real...
            </p>
          </div>

          <div className="mt-8 border-t border-white/10 pt-6">
            <Link
              href="/jogar"
              className="inline-flex items-center gap-2 text-xs font-bold text-muted-foreground hover:text-foreground transition"
            >
              <ArrowLeft className="h-4 w-4" />
              Cancelar e Sair da Sala
            </Link>
          </div>
        </div>
      </div>
    )
  }

  // =========================================================
  // RENDER 2: ARENA DE JOGO ATIVA (Status: 'playing' / 'matched')
  // =========================================================
  if (duel.status === 'playing' || duel.status === 'matched') {
    // Se o jogador atual já respondeu às 10 perguntas mas o adversário ainda está a jogar
    if (isFinishedForMe) {
      return (
        <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12 animate-rise">
          <div className="rounded-4xl border border-primary/40 bg-card/85 p-6 sm:p-10 backdrop-blur-2xl shadow-2xl text-center">
            <div className="grid h-16 w-16 mx-auto place-items-center rounded-2xl bg-primary/20 text-primary ring-1 ring-primary/40 animate-bounce">
              <Check className="h-8 w-8" />
            </div>

            <h2 className="mt-4 font-display text-3xl sm:text-4xl font-black uppercase text-foreground">
              🏁 Concluíste as 10 Perguntas!
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              A tua pontuação provisória: <strong className="text-gold font-black">{me?.score || 0} pts</strong> ({me?.correctCount || 0}/10 certas).
            </p>

            <div className="mt-8 rounded-3xl border border-white/15 bg-black/40 p-6">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Progresso de {opponent?.displayName || 'Adversário'}
              </p>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-sm font-bold text-foreground">
                  Pergunta: {Math.min(10, (opponent?.currentQuestionIndex || 0) + 1)} / 10
                </span>
                <span className="text-xs font-bold text-muted-foreground uppercase">
                  {opponent?.finished ? 'Concluído' : 'A Responder...'}
                </span>
              </div>
              {/* Barra de progresso do adversário */}
              <div className="mt-3 h-3 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-primary to-emerald-400 transition-all duration-500 ease-out"
                  style={{ width: `${Math.min(100, ((opponent?.currentQuestionIndex || 0) / 10) * 100)}%` }}
                />
              </div>
            </div>

            <div className="mt-6 flex flex-col items-center justify-center gap-3">
              <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground animate-pulse">
                <Clock className="h-4 w-4" />
                <span>A aguardar que o adversário submeta todas as respostas...</span>
              </div>

              {opponent && !opponent.finished && (
                <button
                  type="button"
                  onClick={async () => {
                    if (duelId && currentPlayer.uid) {
                      await claimDuelTimeoutVictory(duelId, currentPlayer.uid)
                    }
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 transition active:scale-95 cursor-pointer"
                >
                  ⏱️ Adversário Inativo? Reivindicar Vitória
                </button>
              )}
            </div>
          </div>
        </div>
      )
    }

    // Ecrã ativo de resposta (Timer individual de 60s)
    const timePercentage = calculateTimePercentage(timeLeft, QUESTION_TIME_LIMIT)
    const roundState = feedback?.status === 'CORRECT' ? 'correct' : feedback?.status === 'WRONG' ? 'wrong' : feedback?.status === 'TIMEOUT' ? 'timeout' : selectedOption !== null ? 'locked' : 'idle'
    const isUrgent = timeLeft <= WARNING_TIME_THRESHOLD
    const timeColor =
      timeLeft > 30
        ? 'bg-primary shadow-[0_0_10px_rgba(0,255,162,0.4)]'
        : timeLeft > WARNING_TIME_THRESHOLD
          ? 'bg-gold shadow-[0_0_10px_rgba(255,200,0,0.4)]'
          : 'bg-flag-red shadow-[0_0_15px_rgba(244,63,94,0.8)] animate-pulse'

    return (
      <div className={matchStyles.duel} data-match-stage="pulso-da-nacao-v2-duelo" data-round-state={roundState} style={getArenaPresentation(duel.arenaImage || currentArenaDef.gameImage || currentArenaDef.image).style}>
        <ArenaAtmosphere path={duel.arenaImage || currentArenaDef.gameImage || currentArenaDef.image} feedback={roundState}/>
        <RoundSpectacle state={roundState}/>
        <div className={matchStyles.duelTitle}>
          <img src="/brand/logo.png" alt="Acorda Portugal" />
          <span>Duelo Nacional · 1v1 <small>{currentArenaDef.name}</small></span>
        </div>
        <div className={matchStyles.duelLayout}>
          {/* COLUNA ESQUERDA (LANDSCAPE): VS HEADER + PERGUNTA */}
          <div className={matchStyles.duelLeft}>
            {/* ========================================================= */}
            {/* 1. TOPO: VS HEADER + REAGIR + TEMPO (SHRINK-0)            */}
            {/* ========================================================= */}
            <div className="w-full shrink-0">
              <div className={cn(matchStyles.duelHud, "flex items-center justify-between gap-2 relative overflow-visible")}>
                {/* 1v1 VFX OVERLAYS CLIPPED INSIDE INNER CONTAINER */}
                <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
                  {/* 1v1 VFX OVERLAY: Raio Lusitano */}
                  {feedback?.status === 'CORRECT' && (profile?.equipped?.sfx === 'sfx_raio_lusitano' || streakEffectId === 'sfx_raio_lusitano') && (
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-emerald-500/30 via-yellow-400/40 to-transparent animate-ping" />
                  )}

                  {/* 1v1 VFX OVERLAY: Cravos de Abril */}
                  {feedback?.status === 'CORRECT' && (profile?.equipped?.sfx === 'sfx_cravos_abril' || streakEffectId === 'sfx_cravos_abril') && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
                      <span className="text-lg animate-bounce">🌺</span>
                      <span className="text-base animate-ping ml-2">🌸</span>
                    </div>
                  )}

                  {/* 1v1 VFX OVERLAY: Chama Tripla Verde Néon */}
                  {feedback?.status === 'CORRECT' && streakEffectId === 'streak_chama_tripla' && (
                    <div className="pointer-events-none absolute inset-0 bg-emerald-500/20 shadow-[inset_0_0_30px_rgba(16,185,129,0.7)] animate-pulse" />
                  )}

                  {/* 1v1 VFX OVERLAY: Explosão de Moedas de Ouro */}
                  {feedback?.status === 'CORRECT' && streakEffectId === 'streak_moedas_ouro' && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-around overflow-hidden">
                      <span className="text-lg animate-bounce">🪙</span>
                      <span className="text-xl animate-ping">✨</span>
                    </div>
                  )}

                  {/* 1v1 VFX OVERLAY: Espada de D. Afonso Henriques */}
                  {feedback?.status === 'CORRECT' &&
                    (streakEffectId === 'sfx_espada_conquistador' ||
                      streakEffectId === 'streak_espada_conquistador') && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden z-30 animate-pop">
                        <span className="text-2xl animate-bounce drop-shadow-[0_0_15px_rgba(234,179,8,0.95)]">
                          ⚔️
                        </span>
                      </div>
                    )}
                </div>

                {/* Linha dos Jogadores VS */}
                <div className="flex items-center gap-1.5 sm:gap-2 flex-1 min-w-0 relative">
                  {/* Botão Discreto de Desistência 1v1 */}
                  <GameExitControl
                    mode="1v1"
                    onConfirmExit={handleConfirmSurrender}
                  />
                  <div className="relative shrink-0 w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center">
                    <PlayerAvatar
                      profile={profile ?? undefined}
                      photoURL={me?.photoURL || (me as any)?.avatarUrl || (me as any)?.avatar}
                      displayName={me?.displayName || 'Tu'}
                      isCurrentUser={true}
                      size="sm"
                      activeFrame={me?.equippedFrame || (profile as any)?.equippedFrame}
                      showBadge={false}
                    />
                    {playerReaction && (
                      <ProvocationBubble
                        message={playerReaction.message}
                        sender="player"
                        onDismiss={() => setPlayerReaction(null)}
                      />
                    )}
                  </div>

                  <div className="min-w-0">
                    <span className="font-display text-xs font-black text-foreground truncate block leading-none">
                      {me?.displayName || 'Jogador'} <span className="text-primary text-[10px]">(Tu)</span>
                    </span>
                    <p className="font-display text-xs font-black text-primary text-glow-primary leading-none mt-1">
                      {me?.score || 0} <span className="text-[0.6rem] text-muted-foreground font-normal">pts</span>
                    </p>
                  </div>
                </div>

                {/* Center VS Indicator + Reagir Button */}
                <div className="flex flex-col items-center px-1.5 shrink-0 relative z-30">
                  <div className="flex items-center gap-1">
                    <span className="badge-hud text-flag-red border-flag-red/50 bg-flag-red/20 py-0.2 px-1.5 text-[9px] font-black">
                      VS
                    </span>
                    <span className="font-mono text-[10px] font-black text-gold">
                      {currentQIndex + 1}/10
                    </span>
                  </div>

                  {/* Botão Mini Reagir Desbloqueado */}
                  <div className="relative mt-1">
                    <button
                      type="button"
                      disabled={tauntCooldown > 0}
                      onClick={(e) => {
                        e.stopPropagation()
                        setTauntModalOpen((prev) => !prev)
                      }}
                      className={cn(
                        'relative z-30 pointer-events-auto px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full border border-purple-500/50 bg-purple-500/20 text-purple-300 text-[9px] sm:text-[10px] font-black transition flex items-center gap-1 active:scale-95 cursor-pointer shadow-sm',
                        tauntCooldown > 0
                          ? 'opacity-50 cursor-not-allowed'
                          : 'hover:bg-purple-600/30 hover:border-purple-400'
                      )}
                    >
                      <span>💬</span>
                      <span>{tauntCooldown > 0 ? `${tauntCooldown}s` : 'Reagir'}</span>
                    </button>
                  </div>
                </div>

                {/* Player Right (Opponent) */}
                <div className="flex items-center justify-end gap-2 flex-1 min-w-0 text-right relative">
                  <div className="min-w-0">
                    <div className="flex items-center justify-end gap-1.5 leading-none">
                      <span className="font-display text-xs font-black text-foreground truncate block">
                        {opponent?.displayName || 'Adversário'}
                      </span>
                      <span
                        className={cn(
                          'w-2 h-2 rounded-full inline-block shrink-0',
                          opponent?.finished
                            ? 'bg-blue-400 shadow-[0_0_6px_#60a5fa]'
                            : 'bg-emerald-400 shadow-[0_0_6px_#34d399] animate-pulse'
                        )}
                        title={opponent?.finished ? 'Concluiu as perguntas' : 'Conectado e a responder'}
                      />
                    </div>
                    <p className="font-display text-xs font-black text-amber-400 text-glow-amber leading-none mt-1">
                      {opponent?.score || 0} <span className="text-[0.6rem] text-muted-foreground font-normal">pts</span>
                      <span className="text-muted-foreground/60 mx-1">·</span>
                      <span className="text-[10px] text-muted-foreground font-medium">
                        {opponent?.finished ? 'Fim' : opponentAnswered ? 'Respondeu' : `P${Math.min(10, (opponent?.currentQuestionIndex || 0) + 1)}/10`}
                      </span>
                    </p>
                  </div>

                  <div className="relative shrink-0 w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center">
                    <PlayerAvatar
                      photoURL={opponent?.photoURL || (opponent as any)?.avatarUrl || (opponent as any)?.avatar}
                      displayName={opponent?.displayName || 'Adversário'}
                      isCurrentUser={false}
                      size="sm"
                      activeFrame={opponent?.equippedFrame || (opponent as any)?.frameId}
                      showBadge={false}
                    />
                    {opponentReaction && (
                      <ProvocationBubble
                        message={opponentReaction.message}
                        sender="opponent"
                        onDismiss={() => setOpponentReaction(null)}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Barra de Tempo TV Integrada */}
              <div className="flex flex-col gap-1 mt-1.5 w-full px-0.5">
                <div className="flex items-center justify-between text-xs font-mono font-black">
                  <span className="text-[10px] sm:text-[11px] uppercase tracking-wider text-amber-100 font-bold">
                    {waitingForOpponent ? 'Resposta registada' : isFrozen ? 'Tempo Congelado' : 'Temporizador'}
                  </span>
                  <div
                    className={cn(
                      'flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border transition-all duration-300 font-mono text-xs font-black shadow-sm',
                      isFrozen
                        ? 'border-cyan-400 bg-cyan-950/90 text-cyan-200 shadow-[0_0_12px_rgba(6,182,212,0.5)] animate-pulse'
                        : isUrgent
                          ? 'border-rose-500 bg-rose-950/90 text-rose-300 shadow-[0_0_15px_rgba(244,63,94,0.7)] animate-pulse'
                          : timeLeft <= 15
                            ? 'border-amber-500/70 bg-amber-950/70 text-amber-300'
                            : 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
                    )}
                  >
                    {isFrozen ? (
                      <>
                        <AidArtwork aidId="AID_004" className="h-5 w-5 object-contain" />
                        <span>{timeLeft}s</span>
                      </>
                    ) : (
                      <>
                        <Clock className={cn('h-3.5 w-3.5', isUrgent ? 'text-rose-400 animate-pulse' : 'text-sky-400')} />
                        <span>{timeLeft}s</span>
                      </>
                    )}
                  </div>
                </div>

                <div
                  className={cn(
                    'h-1.5 sm:h-2 w-full rounded-full bg-slate-950/80 overflow-hidden border transition-colors duration-300 p-0.5',
                    isFrozen
                      ? 'border-cyan-400/60 shadow-[0_0_10px_rgba(6,182,212,0.4)]'
                      : isUrgent
                        ? 'border-rose-500/60 shadow-[0_0_10px_rgba(239,68,68,0.5)]'
                        : 'border-blue-500/30'
                  )}
                >
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-1000 ease-linear',
                      isFrozen
                        ? 'bg-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.9)] animate-pulse'
                        : timeLeft > 15
                          ? 'bg-gradient-to-r from-emerald-600 via-emerald-400 to-emerald-200 shadow-[0_0_10px_rgba(52,211,153,0.4)]'
                          : timeLeft > WARNING_TIME_THRESHOLD
                            ? 'bg-gradient-to-r from-amber-500 to-yellow-400 shadow-[0_0_10px_rgba(245,158,11,0.5)]'
                            : 'bg-gradient-to-r from-rose-600 to-red-500 shadow-[0_0_15px_rgba(244,63,94,0.9)] animate-pulse'
                    )}
                    style={{ width: `${timePercentage}%` }}
                  />
                </div>
              </div>
            </div>

            {/* ========================================================= */}
            {/* 2. CENTRO: PAINEL DA PERGUNTA (O CENTRO DO DUELO)         */}
            {/* ========================================================= */}
            <MatchPresenter categorySlug={currentQuestion?.category||'portugal'} className={matchStyles.stageSpace} roundKey={duel.id+':'+currentQIndex} round={currentQIndex} questionId={currentQuestion ? String(currentQuestion.id) : undefined} prompt={cleanQuestionPrompt(currentQuestion?.question || '')} moment={roundState==='idle'?'question':roundState} blocked={luna.blocked || luna.pending || isSurrenderModalOpen || Boolean(selectedPreviewAid)}/>
            <div className={cn(matchStyles.duelPrompt,"w-full flex flex-col items-center justify-center relative")}>
              <div data-feedback={roundState} className={cn(matchStyles.duelQuestion, "w-full min-h-[110px] sm:min-h-[140px] md:min-h-[160px] p-4 sm:p-7 flex flex-col justify-center items-center text-center")}>
                <StudioFrame/>
                <h1 className="text-base sm:text-xl md:text-2xl lg:text-[25px] font-black text-center leading-relaxed text-white tracking-wide break-words hyphens-auto w-full drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
                  {cleanQuestionPrompt(currentQuestion?.question || '')}
                </h1>

              </div>

              {(roundState !== 'idle') && <div className={matchStyles.feedback} data-state={roundState} role="status">{roundState === 'locked' ? <><span className={matchStyles.lockDot}/> Resposta bloqueada · A revelar… <LockMeter/></> : roundState === 'correct' ? 'Resposta certa!' : roundState === 'wrong' ? 'Resposta incorreta' : 'Tempo esgotado'}{waitingForOpponent && <> · A aguardar adversário…</>}</div>}
              {/* Freeze Banner no Duelo */}
              {isFrozen && (
                <div className="mt-2 rounded-xl border border-cyan-400/80 bg-cyan-950/80 px-4 py-1.5 text-xs text-cyan-200 flex items-center justify-center gap-2 backdrop-blur-xl animate-pulse shadow-[0_0_15px_rgba(6,182,212,0.4)] shrink-0 w-full">
                  <AidArtwork aidId="AID_004" className="h-5 w-5 object-contain" />
                  <span className="font-black tracking-wider uppercase">Tempo Congelado ({freezeTimeLeft}s)</span>
                </div>
              )}
            </div>
          </div>

          {/* COLUNA DIREITA (LANDSCAPE): GRELHA DE RESPOSTAS + AJUDAS */}
          <div className={matchStyles.duelRight}>
            {/* Toast / Confirmação de Uso de Ajuda no Duelo */}
            {aidToast && (
              <div className="flex justify-center mb-0.5 w-full animate-pop">
                <div className="px-3.5 py-1 rounded-xl bg-cyan-950/90 border border-cyan-400/80 text-cyan-200 text-xs font-black shadow-lg shadow-cyan-500/20 flex items-center gap-1.5 backdrop-blur-md">
                  <span>{aidToast}</span>
                </div>
              </div>
            )}

            {/* Grelha de Portas de Competição (1 coluna mobile portrait, 2 colunas landscape/tablet) */}
            <div className={matchStyles.options} data-resolving={roundState === 'locked'}>
              {currentQuestion?.options.map((opt, idx) => {
                const isSelected = selectedOption === opt.key
                const isCorrectOption = opt.key === currentQuestion.correct
                const showFeedback = feedback !== null
                const isEliminated = eliminatedOptions.includes(opt.key)
                const optionKey = (['A', 'B', 'C', 'D'][idx] || opt.key) as 'A' | 'B' | 'C' | 'D'

                let state: AnswerState = 'idle'
                if (showFeedback) {
                  // 7. REGRA ABSOLUTA: No TIMEOUT NUNCA revelar correta nem pintar de verde!
                  if (feedback.status !== 'TIMEOUT' && isCorrectOption) {
                    state = 'correct'
                  } else if (isSelected) {
                    state = 'wrong'
                  } else {
                    state = 'muted'
                  }
                } else if (isSelected) {
                  state = 'selected'
                }

                return (
                  <AnswerOption
                    key={opt.key}
                    optionKey={optionKey}
                    text={opt.text}
                    state={state}
                    disabled={Boolean(committedAnswer) || selectedOption !== null || isSubmitting || luna.blocked}
                    eliminated={isEliminated}
                    isSelected={isSelected}
                    publicVotePercent={publicVoteResults?.[idx]}
                    onSelect={() => handleSelectOption(opt.key)}
                  />
                )
              })}
            </div>

            {luna.error && <p role="status" className="text-xs text-amber-300 text-center">{luna.error}</p>}
            {/* Barra das Ajudas (Abaixo das Respostas) */}
            <div className="flex justify-center w-full mt-1">
              <QuizPowerUpsBar
                stockLuna={luna.stock} lunaUsed={luna.used} onUseLuna={luna.open}
                stock5050={aidStocks.stock5050}
                stockFreeze={aidStocks.stockFreeze}
                stockPublicVote={aidStocks.stockPublicVote}
                disabled={feedback !== null || isSubmitting || timeLeft <= 0 || luna.blocked}
                isProcessing={isHelpProcessing || luna.pending}
                used5050={eliminatedOptions.length > 0}
                usedPublicVote={publicVoteResults !== null}
                isFrozen={isFrozen}
                freezeTimeLeft={freezeTimeLeft}
                onUse5050={handleUse5050}
                onUseFreeze={handleUseFreeze}
                onUsePublicVote={handleUsePublicVote}
              />
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {luna.chooser && <CallChooser stocks={luna.stocks} pending={luna.pending} dialCancelable={luna.dialCancelable} openingId={luna.openingId} error={luna.error} onClose={luna.dismiss} onSelect={(id,live,withMicrophone)=>void luna.start(id,live,withMicrophone)}/>}
        {luna.session && <LunaCallModal session={luna.session} onClose={luna.close}/>}
        {/* MODAL DE PRÉ-VISUALIZAÇÃO / CONFIRMAÇÃO DE AJUDA 1V1      */}
        {/* ========================================================= */}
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

        {/* ========================================================= */}
        {/* MODAL / POPUP DE SELEÇÃO DE REAÇÕES (FIXED Z-50)           */}
        {/* ========================================================= */}
        {tauntModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-150 select-none"
            onClick={() => setTauntModalOpen(false)}
          >
            <div
              className="fixed z-50 inset-x-4 bottom-24 max-w-sm mx-auto bg-slate-900/95 border border-cyan-500/40 rounded-2xl p-3.5 shadow-2xl backdrop-blur-md text-white animate-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header com título e botão fechar X */}
              <div className="flex items-center justify-between border-b border-slate-700/60 pb-2 mb-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-base">💬</span>
                  <h3 className="font-display text-xs font-black uppercase tracking-wider text-cyan-300">
                    Enviar Provocação
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setTauntModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Lista de Provocações Rápidas */}
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'boa_sorte', emoji: '🍀', label: 'Boa Sorte!' },
                  { id: 'facil', emoji: '⚡', label: 'Essa era fácil!' },
                  { id: 'medo', emoji: '😱', label: 'Estás com medo?' },
                  { id: 'campeao', emoji: '🏆', label: 'O título é meu!' },
                  { id: 'foco', emoji: '🎯', label: 'Na mouche!' },
                  { id: 'adeus', emoji: '👋', label: 'Já foste!' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={tauntCooldown > 0}
                    onClick={() => {
                      handleSendEmote({
                        id: item.id,
                        emoji: item.emoji,
                        label: item.label,
                        text: `${item.emoji} ${item.label}`,
                        category: 'provocacao',
                        price: 0,
                        rarity: 'COMUM',
                      } as any)
                    }}
                    className="flex items-center gap-2 p-2 rounded-xl bg-slate-800/90 border border-slate-700 hover:border-cyan-400 hover:bg-cyan-950/40 active:scale-95 transition-all text-left cursor-pointer"
                  >
                    <span className="text-lg shrink-0">{item.emoji}</span>
                    <span className="text-xs font-bold text-slate-100 leading-tight truncate">
                      {item.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // RENDER 3: resultado do duelo em palco dedicado, preservando as ações reais.
  return (
    <DuelResultScreen
      duel={duel}
      uid={currentPlayer.uid}
      profile={profile}
      me={me}
      reward={claimedReward}
      rewardError={claimRewardError}
      claiming={isClaimingReward}
      rematchLoading={rematchLoading}
      onClaim={handleClaimRewards}
      onRequest={handleRequestRematch}
      onAccept={handleAcceptRematch}
      onDecline={handleDeclineRematch}
      onSearch={() => setMatchmakingModalOpen(true)}
      arena={duel.arenaImage || currentArenaDef.gameImage || currentArenaDef.imagePath}
    >
      {/* Modal de Matchmaking para procurar outro adversário */}
      <DuelMatchmakingModal
        isOpen={matchmakingModalOpen}
        onClose={() => setMatchmakingModalOpen(false)}
        onMatchStart={(newMatchId) => {
          setMatchmakingModalOpen(false)
          if (onDuelChange) {
            onDuelChange(newMatchId)
          } else {
            router.push(`/jogar/duelo?id=${newMatchId}`)
          }
        }}
      />

      {/* ========================================================= */}
      {/* MODAL / HUD DE EMOTES & REAÇÕES RÁPIDAS 1V1 */}
      {/* ========================================================= */}
      <DuelEmotePicker
        isOpen={tauntModalOpen}
        onClose={() => setTauntModalOpen(false)}
        onSendEmote={handleSendEmote}
        cooldown={tauntCooldown}
        equippedEmoteIds={(profile as any)?.equipped?.emotes}
      />
    </DuelResultScreen>
  )
}
