'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { onAuthStateChanged, signOut, type User } from 'firebase/auth'
import { doc, setDoc, onSnapshot, serverTimestamp, getDoc, getDocFromServer, runTransaction } from 'firebase/firestore'
import { auth, db } from '@/lib/firebase'
import { clearForeignAccountCache } from '@/lib/wallet-session'
import { retryPendingXp } from '@/lib/pending-xp'
import { performLogout } from '@/lib/auth-helpers'
import type { UserProfile } from '@/lib/game-data'
import { calculateLevelProgress } from '@/lib/progression'
import { getImperativeMatchActive } from '@/lib/game-active-state'
import { sendRealHeartbeat, markRealOffline, HEARTBEAT_INTERVAL_MS, type RealUserActivity } from '@/lib/real-presence'
import {
  getAvatarById,
  DEFAULT_AVATAR,
  STARTER_AVATAR_ID,
  FREE_AVATAR_IDS,
  isFreeAvatar,
  resolveProfileAvatar,
  normalizeAvatarId,
} from '@/lib/avatars'

import { restoreUserSession, checkUserSession, getSessionConfirmedAt, getVerifiedSessionId, isVerifiedSession, markSessionTerminated, forgetVerifiedSession, isSessionTerminated, terminateLocalSession } from '@/lib/session-manager'
import { SESSION_CHECK_INTERVAL_MS, SESSION_OFFLINE_DEBOUNCE_MS, sessionConfirmationRemaining, sessionRetryDelay, sessionNextCheckDelay, shouldCheckSessionOnForeground } from '@/lib/session-recovery'
import { SessionConnectionNotice, type SessionGate } from '@/components/session-connection-notice'

import {
  VALID_DISTRICTS,
  getDistrictCities,
  isValidDistrict,
  isValidCityForDistrict,
  getDefaultCityForDistrict,
  normalizeDistrict,
} from '@/data/districts'
import { ECONOMY_CONFIG } from '@/src/data/economy'
import {
  DEFAULT_STARTER_TITLE_ID,
  DEFAULT_STARTER_TITLE_NAME,
  resolvePlayerEquippedTitle,
  sanitizeTitleName,
} from '@/lib/titles'
import {
  extractUserCoins,
  extractUserXp,
  extractUserLevel,
  extractUserInventory,
  extractUserEquipped,
  safeSyncLog,
} from '@/lib/economy-helpers'

export type AuthLifecycleState =
  | 'AUTH_INITIALIZING'
  | 'AUTHENTICATED'
  | 'AUTH_UNAUTHENTICATED'
  | 'NETWORK_TEMPORARY_ERROR'
  | 'AUTH_ERROR_REAL'
  | 'FIRESTORE_TEMPORARY_ERROR'
  | 'SESSION_EXPIRED_REAL'

export type AuthState = {
  user: User | null
  authResolved: boolean
  authStatus: AuthLifecycleState
  authInitializationError: string | null
  profile: UserProfile | null
  profileLoading: boolean
  profileError: string | null
  needsDistrictSelection: boolean
  setNeedsDistrictSelection: (needs: boolean) => void
  retryProfile: () => void
  updateProfileLocally: (updater: Partial<UserProfile> | ((prev: UserProfile | null) => UserProfile | null)) => void
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

/**
 * Função auxiliar para hidratar um perfil inicial a partir da cache local
 * para evitar qualquer ecrã em branco enquanto o Firestore responde.
 */
function getCachedInitialProfile(uid: string, fallbackName: string, fallbackEmail: string): UserProfile | null {
  if (typeof window === 'undefined') return null
  try {
    const cachedUid = localStorage.getItem('cached_uid')
    // Apenas utilizar cache se pertencer comprovadamente a este utilizador autenticado
    if (!cachedUid || cachedUid !== uid) return null

    const savedXpRaw = localStorage.getItem('user_xp')
    if (savedXpRaw === null || isNaN(Number(savedXpRaw))) return null

    const savedName = localStorage.getItem('user_display_name') || fallbackName
    const savedDistrict = localStorage.getItem('user_district') || ''
    const savedCity = localStorage.getItem('user_city') || ''
    const savedAvatarId = localStorage.getItem('user_equipped_avatar_id') || localStorage.getItem('equipped_avatar_id') || STARTER_AVATAR_ID
    const savedTitleId = localStorage.getItem('equipped_title_id') || DEFAULT_STARTER_TITLE_ID
    const savedTitleName = localStorage.getItem('equipped_title') || DEFAULT_STARTER_TITLE_NAME
    const savedFrame = localStorage.getItem('user_equipped_frame') || null
    const savedArena = localStorage.getItem('equipped_arena') || 'arena_1'
    const savedStreakRaw = localStorage.getItem('user_streak')
    const savedStreak = savedStreakRaw ? Number(savedStreakRaw) : 0
    const savedXp = Math.max(0, Number(savedXpRaw))
    const savedLevel = calculateLevelProgress(savedXp).currentLevel.level

    // The local profile cache never restores wallet balances.
    const coinsVal = 0
    const resolvedAvatar = getAvatarById(savedAvatarId)
    const cachedPhoto = resolvedAvatar.image

    return {
      uid,
      email: fallbackEmail,
      displayName: savedName,
      username: savedName,
      district: savedDistrict,
      districtLocked: Boolean(savedDistrict),
      city: savedCity,
      cityLocked: Boolean(savedCity),
      representedDistrict: savedDistrict,
      representedCity: savedCity,
      title: savedTitleName,
      equippedTitle: savedTitleName,
      equippedTitleId: savedTitleId,
      equippedFrame: savedFrame,
      equippedArena: savedArena,
      level: savedLevel,
      xp: savedXp,
      coins: coinsVal,
      euros: coinsVal,
      photoURL: cachedPhoto,
      streak: savedStreak,
      gamesPlayed: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      questionsAnswered: 0,
      correctAnswers: 0,
      incorrectAnswers: 0,
      totalQuestions: 0,
      bestStreak: savedStreak,
      unlockedAchievements: [],
      claimedAchievements: {},
      categoryStats: {},
      stats: {},
      badges: ['novico'],
      inventory: {
        avatars: [...new Set([...FREE_AVATAR_IDS, resolvedAvatar.id])],
        arenas: ['arena_1'],
        titles: [DEFAULT_STARTER_TITLE_ID],
        taunts: ['pack_basico'],
        frames: ['default'],
        utilities: { fiftyFifty: 0, freezeTime: 0, publicVote: 0, hints: 0 },
      },
      equipped: {
        avatar: cachedPhoto,
        avatarId: resolvedAvatar.id || STARTER_AVATAR_ID,
        frameId: savedFrame || 'default',
        title: savedTitleId,
        titleId: savedTitleId,
        titleName: savedTitleName,
        arena: savedArena,
      },
      consumables: { help5050: 0, freezeTime: 0, publicVote: 0, hints: 0 },
      lastVaultOpenedAt: (() => {
        const raw = localStorage.getItem('user_last_vault_opened_at')
        return raw && !isNaN(Number(raw)) ? Number(raw) : null
      })(),
      dailyVault: null,
    }
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [authStatus, setAuthStatus] = useState<AuthLifecycleState>('AUTH_INITIALIZING')
  const [authInitializationError, setAuthInitializationError] = useState<string | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [profileLoading, setProfileLoading] = useState(true)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [needsDistrictSelection, setNeedsDistrictSelection] = useState(false)
  const [selectedDistrictInput, setSelectedDistrictInput] = useState('')
  const [selectedCityInput, setSelectedCityInput] = useState('')
  const [isSubmittingDistrict, setIsSubmittingDistrict] = useState(false)

  // Referências para controlo de listeners e retries sem re-render excessivo
  const snapshotUnsubRef = useRef<(() => void) | null>(null)
  const firestoreRetryCountRef = useRef(0)
  const firestoreRetryTimerRef = useRef<NodeJS.Timeout | null>(null)
  const currentUidRef = useRef<string | null>(null)

  const [sessionGate, setSessionGate] = useState<SessionGate>(null)
  const sessionLockedRef = useRef(false)
  const sessionEpoch = useRef(0)
  const retrySessionRef = useRef<() => void>(() => {})
  const invalidateExclusiveSession = useCallback((uid: string) => {
    if (auth.currentUser?.uid !== uid || isSessionTerminated()) return
    sessionEpoch.current++
    sessionLockedRef.current = true
    markSessionTerminated()
    snapshotUnsubRef.current?.()
    snapshotUnsubRef.current = null
    currentUidRef.current = null
    setUser(null)
    setProfile(null)
    setProfileLoading(false)
    setNeedsDistrictSelection(false)
    setAuthStatus('AUTH_UNAUTHENTICATED')
    setSessionGate('checking')
    try { clearForeignAccountCache(window.localStorage, null) } catch {}
    void terminateLocalSession()
  }, [])

  const retryProfile = useCallback(() => {
    if (firestoreRetryTimerRef.current) {
      clearTimeout(firestoreRetryTimerRef.current)
      firestoreRetryTimerRef.current = null
    }
    firestoreRetryCountRef.current = 0
    if (user?.uid) {
      subscribeToUserProfile(user)
    }
  }, [user])

  useEffect(() => {
    if (!user?.uid) return
    const uid = user.uid
    const retry = () => { void retryPendingXp(uid) }
    const reconcile = async () => {
      try {
        const token = await user.getIdToken()
        if (auth.currentUser?.uid !== uid) return
        await fetch('/api/progression/sync', {method:'POST',headers:{Authorization:'Bearer '+token},cache:'no-store'})
      } catch {}
    }
    void reconcile()
    retry()
    const timer = setInterval(retry, 30000)
    window.addEventListener('online', retry)
    window.addEventListener('online', reconcile)
    return () => { clearInterval(timer); window.removeEventListener('online', retry); window.removeEventListener('online', reconcile) }
  }, [user?.uid])

  const updateProfileLocally = useCallback((updater: Partial<UserProfile> | ((prev: UserProfile | null) => UserProfile | null)) => {
    setProfile((prev) => {
      const updated = typeof updater === 'function' ? updater(prev) : (prev ? { ...prev, ...updater } : null)
      if (updated && updated.uid !== auth.currentUser?.uid) return prev
      if (updated && prev?.uid === updated.uid && updated.xp < prev.xp) { updated.xp = prev.xp; updated.level = calculateLevelProgress(prev.xp).currentLevel.level }
      if (updated && typeof window !== 'undefined') {
        try {
          if (typeof updated.xp === 'number') localStorage.setItem('user_xp', String(updated.xp))
          if (typeof updated.level === 'number') localStorage.setItem('user_level', String(updated.level))
          if (typeof updated.streak === 'number') localStorage.setItem('user_streak', String(updated.streak))
        } catch {}
      }
      return updated
    })
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!user?.uid) return
    try {
      const { getDoc, getDocFromServer } = await import('firebase/firestore')
      let snap
      try {
        snap = await getDocFromServer(doc(db, 'users', user.uid))
      } catch {
        snap = await getDoc(doc(db, 'users', user.uid))
      }
      if (snap.exists()) {
        if (auth.currentUser?.uid !== user.uid || snap.metadata.fromCache) return
        const data = snap.data()
        const currentXp = extractUserXp(data)
        const coinsVal = extractUserCoins(data)
        const levelVal = extractUserLevel(data, currentXp)
        try {
          if (typeof window !== 'undefined' && Number.isFinite(currentXp)) {
            localStorage.setItem('user_xp', String(currentXp))
            localStorage.setItem('user_level', String(levelVal))
          }
        } catch {}
        setProfile((prev) => {
          if (!prev || prev.uid !== user.uid || auth.currentUser?.uid !== user.uid) return prev
          return {
            ...prev,
            xp: currentXp,
            coins: coinsVal,
            euros: coinsVal,
            level: levelVal,
            streak: typeof data.streak === 'number' ? data.streak : prev.streak,
            gamesPlayed: typeof data.gamesPlayed === 'number' ? data.gamesPlayed : prev.gamesPlayed,
            correctAnswers: typeof data.correctAnswers === 'number' ? data.correctAnswers : prev.correctAnswers,
            questionsAnswered: typeof data.questionsAnswered === 'number' ? data.questionsAnswered : prev.questionsAnswered,
          }
        })
      }
    } catch (err) {
      console.warn('[AUTH] Erro ao atualizar perfil remotamente:', err)
    }
  }, [user?.uid])

  // 1. Resiliência de Rede Passiva e Sincronização em Tempo Real via Eventos
  useEffect(() => {
    const handleOnline = async () => {
      console.log('[AUTH] Ligação de rede restaurada.')
      setAuthStatus((prev) => (prev === 'NETWORK_TEMPORARY_ERROR' ? (user ? 'AUTHENTICATED' : 'AUTH_UNAUTHENTICATED') : prev))

      if (user?.uid && !profileRef.current) {
        subscribeToUserProfile(user)
      }
    }

    const handleOffline = () => {
      console.warn('[AUTH] Ligação de rede offline detetada. Sessão e estado preservados.')
      // Do not resolve Firebase or present login while a cold-start session is still being restored.
      setAuthStatus(prev => prev === 'AUTH_INITIALIZING' ? prev : 'NETWORK_TEMPORARY_ERROR')
    }

    const handleProfileUpdated = (e: Event) => {
      const customEvt = e as CustomEvent<any>
      if (!customEvt.detail) return
      // Ignorar eventos com origem no próprio listener do auth_provider para evitar loops e reflexões
      if (customEvt.detail._source === 'auth_provider') return

      setProfile((prev) => {
        if (!prev || prev.uid !== auth.currentUser?.uid) return prev
        const d = customEvt.detail
        if (d.uid !== prev.uid) return prev
        const newXp = typeof d.xp === 'number' && Number.isFinite(d.xp) ? Math.max(prev.xp, d.xp) : prev.xp
        const newLevel = calculateLevelProgress(newXp).currentLevel.level
        const newCoins = prev.coins ?? prev.euros ?? 0
        const newStreak = typeof d.streak === 'number' ? d.streak : prev.streak
        const newGamesPlayed = typeof d.gamesPlayed === 'number' ? d.gamesPlayed : prev.gamesPlayed
        const newCorrectAnswers = typeof d.correctAnswers === 'number' ? d.correctAnswers : prev.correctAnswers
        const newQuestionsAnswered = typeof d.questionsAnswered === 'number' ? d.questionsAnswered : prev.questionsAnswered
        const newBestStreak = typeof d.bestStreak === 'number' ? d.bestStreak : prev.bestStreak

        // Verificação estrita de igualdade: se não há alterações, retorna prev sem re-renderizar
        if (
          prev.xp === newXp &&
          prev.level === newLevel &&
          prev.coins === newCoins &&
          prev.euros === newCoins &&
          prev.streak === newStreak &&
          prev.gamesPlayed === newGamesPlayed &&
          prev.correctAnswers === newCorrectAnswers &&
          prev.questionsAnswered === newQuestionsAnswered &&
          prev.bestStreak === newBestStreak &&
          !d.categoryStats && !d.dailyReward
        ) {
          return prev
        }

        console.log('[AUTH] Sincronização em tempo real via profile_updated:', d)

        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('user_xp', String(newXp))
            localStorage.setItem('user_level', String(newLevel))
            localStorage.setItem('user_streak', String(newStreak))
          } catch {}
        }

        return {
          ...prev,
          xp: newXp,
          level: newLevel,
          coins: newCoins,
          euros: newCoins,
          streak: newStreak,
          gamesPlayed: newGamesPlayed,
          correctAnswers: newCorrectAnswers,
          questionsAnswered: newQuestionsAnswered,
          bestStreak: newBestStreak,
          categoryStats: d.categoryStats
            ? { ...(prev.categoryStats || {}), ...d.categoryStats }
            : prev.categoryStats,
          dailyMissions: d.dailyMissions ? d.dailyMissions : prev.dailyMissions,
          dailyReward: d.dailyReward ?? prev.dailyReward,
        }
      })
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    window.addEventListener('profile_updated', handleProfileUpdated)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('profile_updated', handleProfileUpdated)
    }
  }, [user?.uid])

  // 2. Função segura de subscrição ao perfil Firestore com Silent Retry
  const subscribeToUserProfile = useCallback((currentUser: User) => {
    if (!isVerifiedSession(currentUser.uid)) return
    // Limpar listener anterior se existir
    if (snapshotUnsubRef.current) {
      snapshotUnsubRef.current()
      snapshotUnsubRef.current = null
    }

    currentUidRef.current = currentUser.uid
    const userDocRef = doc(db, 'users', currentUser.uid)

    // A successful server-verified session belongs to this UID, not to an old
    // deleted account that previously used the device. Retain UID tombstones.
    try {
      if (localStorage.getItem('account_deleted_' + currentUser.uid) !== 'true') {
        localStorage.removeItem('account_deleted')
        sessionStorage.removeItem('account_deleted')
      }
    } catch {}
    // Se a conta estiver marcada como eliminada localmente, abortar imediatamente e desautenticar
    if (typeof window !== 'undefined' && (
      localStorage.getItem('account_deleted') === 'true' ||
      sessionStorage.getItem('account_deleted') === 'true' ||
      localStorage.getItem(`account_deleted_${currentUser.uid}`) === 'true'
    )) {
      console.log('[AUTH] Conta marcada como eliminada. Ignorando subscrição e terminando sessão.')
      setProfile(null)
      setUser(null)
      setProfileLoading(false)
      setAuthStatus('AUTH_UNAUTHENTICATED')
      try {
        signOut(auth)
      } catch {}
      return
    }

    // Hidratação instantânea da cache se ainda não houver perfil
    setProfile((prev) => {
      if (prev && prev.uid === currentUser.uid) return prev
      return getCachedInitialProfile(
        currentUser.uid,
        currentUser.displayName || currentUser.email?.split('@')[0] || 'Jogador',
        currentUser.email || ''
      )
    })

    console.log('[AUTH] A iniciar listener Firestore de perfil para UID:', currentUser.uid)

    try {
      const unsub = onSnapshot(
        userDocRef,
        { includeMetadataChanges: true },
        async (docSnap) => {
          if (currentUidRef.current !== currentUser.uid || auth.currentUser?.uid !== currentUser.uid || docSnap.metadata.hasPendingWrites || !isVerifiedSession(currentUser.uid)) return
          firestoreRetryCountRef.current = 0
          if (firestoreRetryTimerRef.current) {
            clearTimeout(firestoreRetryTimerRef.current)
            firestoreRetryTimerRef.current = null
          }

          if (docSnap.exists()) {
            const data = docSnap.data()

            if (!docSnap.metadata.fromCache && !docSnap.metadata.hasPendingWrites && typeof data.exclusiveSessionId === 'string' &&
                data.exclusiveSessionId !== getVerifiedSessionId(currentUser.uid)) {
              // Public profile markers are not authoritative credentials. A
              // delayed snapshot can still contain the previous lease.
              // Ask the private session service before revoking this device.
              void checkUserSession(currentUser).then(result => {
                if (result === 'conflict' && auth.currentUser?.uid === currentUser.uid) invalidateExclusiveSession(currentUser.uid)
              })
            }

            const coinsVal = extractUserCoins(data)
            const xpVal = extractUserXp(data)
            const levelVal = extractUserLevel(data, xpVal)
            const nameVal = data.name || data.displayName || data.username || currentUser.displayName || currentUser.email?.split('@')[0] || 'Jogador'

            safeSyncLog('AUTH_SNAPSHOT', {
              uid: currentUser.uid,
              coins: coinsVal,
              xp: xpVal,
              level: levelVal,
              fromCache: docSnap.metadata.fromCache,
            })

            // Validação territorial
            const rawDistrict = typeof data.district === 'string' ? data.district.trim() : typeof data.representedDistrict === 'string' ? data.representedDistrict.trim() : ''
            const isValidDist = isValidDistrict(rawDistrict)
            const districtVal = isValidDist ? (normalizeDistrict(rawDistrict) || rawDistrict) : ''
            const rawCity = typeof data.city === 'string' ? data.city.trim() : typeof data.representedCity === 'string' ? data.representedCity.trim() : ''
            const cityVal = rawCity && isValidCityForDistrict(districtVal, rawCity) ? rawCity : (districtVal ? getDefaultCityForDistrict(districtVal) : '')
            const districtLockedVal = Boolean(data.districtLocked && districtVal)
            const cityLockedVal = Boolean(data.cityLocked && cityVal)
            const needsDistrict = !districtVal || !isValidDist || !districtLockedVal
            setNeedsDistrictSelection(needsDistrict)

            const resolvedTitle = resolvePlayerEquippedTitle(data as any, xpVal)
            const equippedTitleIdVal = data.equippedTitleId || (data.equipped as any)?.titleId || (data.equipped as any)?.title || resolvedTitle.id
            const equippedTitleNameVal = resolvedTitle.cleanName || DEFAULT_STARTER_TITLE_NAME

            // Resolução do avatar (autoritativa e canónica sem higienização destrutiva)
            let resolvedAvatar = resolveProfileAvatar(data)
            let avatarVal = resolvedAvatar.image
            let avatarIdVal = resolvedAvatar.id

            // Higienização de posse: se o avatar atual não é o starter e não pertence ao inventário legítimo
            const rawUserAvatars: string[] = Array.isArray(data.inventory?.avatars) ? data.inventory.avatars : [STARTER_AVATAR_ID]
            const isStarter = isFreeAvatar(avatarIdVal)
            const isOwned = isStarter || rawUserAvatars.map(normalizeAvatarId).includes(avatarIdVal) || (Array.isArray(data.unlockedAvatars) && data.unlockedAvatars.map(normalizeAvatarId).includes(avatarIdVal))

            if (!isOwned) {
              resolvedAvatar = DEFAULT_AVATAR
              avatarVal = DEFAULT_AVATAR.image
              avatarIdVal = STARTER_AVATAR_ID
            }


            // Preservar SEMPRE todos os avatares já adquiridos / desbloqueados
            const sanitizedInventoryAvatars = Array.from(new Set([
              ...FREE_AVATAR_IDS,
              ...rawUserAvatars,
              ...(Array.isArray(data.unlockedAvatars) ? data.unlockedAvatars : []),
            ]))

            const invData = extractUserInventory(data)
            const equippedData = extractUserEquipped(data, xpVal)

            const loadedProfile: UserProfile = {
              uid: currentUser.uid,
              email: currentUser.email || data.email || '',
              displayName: nameVal,
              username: data.username || nameVal,
              district: districtVal,
              districtLocked: districtLockedVal,
              city: cityVal,
              cityLocked: cityLockedVal,
              representedDistrict: districtVal,
              representedCity: cityVal,
              title: equippedTitleNameVal,
              equippedTitle: equippedTitleNameVal,
              equippedTitleId: equippedTitleIdVal,
              equippedFrame: equippedData.frameId || data.equippedFrame || (data.equipped as any)?.frameId || null,
              equippedArena: equippedData.arenaId || data.equippedArena || (data.equipped as any)?.arena || 'arena_1',
              equippedEmotes: Array.isArray(data.equippedEmotes) ? data.equippedEmotes : (Array.isArray(data.equipped?.emotes) ? data.equipped.emotes : ['provocacao_1', 'provocacao_2', 'provocacao_3', 'provocacao_4']),
              equippedTaunts: Array.isArray(data.equippedTaunts) ? data.equippedTaunts : (Array.isArray(data.equipped?.taunts) ? data.equipped.taunts : ['pack_basico']),
              preferences: data.preferences || {},
              level: levelVal,
              xp: xpVal,
              coins: coinsVal,
              euros: coinsVal,
              photoURL: avatarVal,
              streak: typeof data.streak === 'number' ? data.streak : 0,
              gamesPlayed: typeof data.gamesPlayed === 'number' ? data.gamesPlayed : (data.stats?.totalGames || 0),
              wins: typeof data.wins === 'number' ? data.wins : (data.stats?.duelsWon || 0),
              losses: typeof data.stats?.duelsLost === 'number' ? data.stats.duelsLost : (typeof data.losses1v1 === 'number' ? data.losses1v1 : 0),
              draws: typeof data.draws === 'number' ? data.draws : (data.stats?.duelsDrawn || 0),
              wins1v1: typeof data.stats?.duelsWon === 'number' ? data.stats.duelsWon : (typeof data.wins1v1 === 'number' ? data.wins1v1 : 0),
              losses1v1: typeof data.stats?.duelsLost === 'number' ? data.stats.duelsLost : (typeof data.losses1v1 === 'number' ? data.losses1v1 : 0),
              draws1v1: typeof data.stats?.duelsDrawn === 'number' ? data.stats.duelsDrawn : (typeof data.draws1v1 === 'number' ? data.draws1v1 : (typeof data.draws === 'number' ? data.draws : 0)),
              questionsAnswered: typeof data.questionsAnswered === 'number' ? data.questionsAnswered : (data.totalQuestions || 0),
              correctAnswers: typeof data.correctAnswers === 'number' ? data.correctAnswers : 0,
              incorrectAnswers: typeof data.incorrectAnswers === 'number' ? data.incorrectAnswers : 0,
              totalQuestions: typeof data.totalQuestions === 'number' ? data.totalQuestions : 0,
              bestStreak: typeof data.bestStreak === 'number' ? data.bestStreak : 0,
              districtPoints: typeof data.districtPoints === 'number' ? data.districtPoints : 0,
              districtGamesPlayed: typeof data.districtGamesPlayed === 'number' ? data.districtGamesPlayed : 0,
              cityPoints: typeof data.cityPoints === 'number' ? data.cityPoints : 0,
              cityGamesPlayed: typeof data.cityGamesPlayed === 'number' ? data.cityGamesPlayed : 0,
              multiplayer: data.multiplayer || {},
              events: data.events || {},
              unlockedAchievements: Array.isArray(data.unlockedAchievements) ? data.unlockedAchievements : [],
              claimedAchievements: (data.claimedAchievements as Record<string, boolean>) || {},
              categoryStats: (data.categoryStats as Record<string, any>) || {},
              stats: (data.stats as Record<string, any>) || {},
              isFounder: Boolean(data.isFounder),
              answeredQuestionIds: Array.isArray(data.answeredQuestionIds) ? data.answeredQuestionIds : [],
              badges: Array.isArray(data.badges) ? data.badges : ['novico'],
              inventory: {
                ...(data.inventory || {}),
                avatars: invData.avatars,
                arenas: invData.arenas,
                titles: invData.titles,
                taunts: invData.taunts,
                frames: invData.frames,
                utilities: invData.utilities,
              },
              equipped: {
                ...(data.equipped || {}),
                avatar: avatarVal,
                avatarId: avatarIdVal,
                frameId: equippedData.frameId || data.equippedFrame || 'default',
                title: equippedTitleIdVal,
                titleId: equippedTitleIdVal,
                titleName: equippedTitleNameVal,
                arena: equippedData.arenaId || (data.equipped as any)?.arena || 'arena_1',
              },
              consumables: {
                help5050: invData.utilities.fiftyFifty,
                freezeTime: invData.utilities.freezeTime,
                publicVote: invData.utilities.publicVote,
                hints: invData.utilities.hints,
              },
              acordas: coinsVal,
              moedas: coinsVal,
              rating: typeof data.rating === 'number' ? data.rating : 1000,
              unlockedArenas: Array.isArray(data.unlockedArenas) ? data.unlockedArenas : invData.arenas,
              unlockedFrames: Array.isArray(data.unlockedFrames) ? data.unlockedFrames : invData.frames,
              unlockedAvatars: sanitizedInventoryAvatars,
              itemsPurchased: Array.isArray(data.itemsPurchased) ? data.itemsPurchased : [],
              activeSession: data.activeSession || null,
              currentSessionId: data.currentSessionId || data.activeSession?.sessionId || null,
              lastVaultOpenedAt:
                typeof data.lastVaultOpenedAt === 'number'
                  ? data.lastVaultOpenedAt
                  : (typeof data.dailyVault?.lastOpenedAt === 'number'
                      ? data.dailyVault.lastOpenedAt
                      : null),
              dailyVault: data.dailyVault || null,
              dailyMissions: data.dailyMissions || null,
              dailyReward: data.dailyReward,
              historical_conquests: Array.isArray(data.historical_conquests) ? data.historical_conquests : [],
              event_rewards: data.event_rewards && typeof data.event_rewards === 'object' ? data.event_rewards : {},

            }

            setProfile(prev => docSnap.metadata.fromCache && prev?.uid === currentUser.uid && prev.xp > xpVal ? {...loadedProfile,xp:prev.xp,level:calculateLevelProgress(prev.xp).currentLevel.level} : loadedProfile)
            setProfileLoading(false)
            setProfileError(null)
            setAuthStatus('AUTHENTICATED')

            // Cache local para restauração imediata em futuros carregamentos
            if (typeof window !== 'undefined') {
              try {
                localStorage.setItem('cached_uid', currentUser.uid)
                if (!docSnap.metadata.fromCache) {
                  localStorage.setItem('user_xp', String(xpVal))
                  localStorage.setItem('user_level', String(levelVal))
                }
                localStorage.setItem('user_display_name', nameVal)
                if (loadedProfile.lastVaultOpenedAt) {
                  localStorage.setItem('user_last_vault_opened_at', String(loadedProfile.lastVaultOpenedAt))
                }
                if (districtVal) {
                  localStorage.setItem('user_district', districtVal)
                  localStorage.setItem('user_represented_district', districtVal)
                }
                if (cityVal) {
                  localStorage.setItem('user_city', cityVal)
                  localStorage.setItem('user_represented_city', cityVal)
                }
                localStorage.setItem('user_equipped_avatar', avatarVal)
                localStorage.setItem('user_equipped_avatar_id', avatarIdVal)
                localStorage.setItem('equipped_avatar_id', avatarIdVal)
                if (equippedData.frameId) {
                  localStorage.setItem('user_equipped_frame', equippedData.frameId)
                }
                if (equippedData.arenaId) {
                  localStorage.setItem('equipped_arena', equippedData.arenaId)
                }
                localStorage.setItem('equipped_title_id', equippedTitleIdVal)
                localStorage.setItem('equipped_title', equippedTitleNameVal)
                localStorage.setItem('user_equipped_title', equippedTitleNameVal)

                window.dispatchEvent(new CustomEvent('balance_updated', { detail: { uid: currentUser.uid, coins: coinsVal, _source: 'auth_provider' } }))
                window.dispatchEvent(new CustomEvent('profile_updated', { detail: { ...loadedProfile, _source: 'auth_provider' } }))
                window.dispatchEvent(new CustomEvent('inventory_updated'))
                window.dispatchEvent(new Event('avatarChanged'))
                window.dispatchEvent(new Event('frameChanged'))
                window.dispatchEvent(new Event('arenaChanged'))
                window.dispatchEvent(new Event('titleChanged'))
                window.dispatchEvent(new Event('consumables_updated'))
              } catch (storageErr) {
                console.warn('[AUTH] Storage local restrito:', storageErr)
              }
            }
          } else {
            // PROTEÇÃO CRÍTICA ANTI-RESET E ANTI-RESSURREIÇÃO:
            // 1. Se a conta foi eliminada localmente, abortar imediatamente e desautenticar
            const isDeletedLocally = typeof window !== 'undefined' && (
              localStorage.getItem('account_deleted') === 'true' ||
              sessionStorage.getItem('account_deleted') === 'true' ||
              localStorage.getItem(`account_deleted_${currentUser.uid}`) === 'true'
            )
            if (isDeletedLocally) {
              console.log('[AUTH] Conta marcada como eliminada. Ignorando criação default e encerrando sessão.')
              setProfile(null)
              setUser(null)
              setProfileLoading(false)
              try {
                const { signOut } = await import('firebase/auth')
                await signOut(auth)
              } catch {}
              return
            }

            // 2. Se docSnap veio da cache local (novo browser, aba incógnita, limpeza de cookies),
            // NUNCA criar documento default nem sobrescrever XP! Aguardar pelo snapshot do servidor.
            if (docSnap.metadata.fromCache) {
              console.log('[AUTH] docSnap ausente na cache local, aguardando resposta autoritativa do servidor...')
              return
            }

            // 3. Confirmar se a conta está registada em deleted_accounts (tombstone)
            try {
              const { getDoc, doc } = await import('firebase/firestore')
              const tombSnap = await getDoc(doc(db, 'deleted_accounts', currentUser.uid))
              if (tombSnap.exists()) {
                console.log('[AUTH] Conta registada no índice deleted_accounts. Encerrando sessão imediatamente.')
                if (typeof window !== 'undefined') {
                  localStorage.setItem('account_deleted', 'true')
                  sessionStorage.setItem('account_deleted', 'true')
                  localStorage.setItem(`account_deleted_${currentUser.uid}`, 'true')
                }
                setProfile(null)
                setUser(null)
                setProfileLoading(false)
                try {
                  const { signOut } = await import('firebase/auth')
                  await signOut(auth)
                } catch {}
                return
              }
            } catch {}

            // 4. Confirmar ativamente no servidor Firestore se o utilizador existe antes de criar qualquer default
            try {
              const serverCheck = await getDocFromServer(userDocRef)
              if (serverCheck.exists()) {
                console.warn('[AUTH] Documento do utilizador já existe no servidor! Abortando criação default.')
                return
              }
            } catch (checkErr) {
              console.warn('[AUTH] Verificação no servidor falhou, adiando criação para evitar sobrescrita acidental:', checkErr)
              return
            }

            // 5. Se a conta não é recém-criada (< 3 minutos), trata-se de conta apagada ou sem permissão.
            // NUNCA criar documento default para contas antigas que não tenham documento no Firestore!
            const accountCreationTime = currentUser.metadata.creationTime ? new Date(currentUser.metadata.creationTime).getTime() : 0
            const isBrandNewAccount = accountCreationTime > 0 && (Date.now() - accountCreationTime < 180_000)
            if (!isBrandNewAccount) {
              console.warn('[AUTH] Conta antiga sem documento no Firestore. Abortando recriação fantasma e encerrando sessão.')
              setProfile(null)
              setUser(null)
              setProfileLoading(false)
              try {
                const { signOut } = await import('firebase/auth')
                await signOut(auth)
              } catch {}
              return
            }

            // Novo Utilizador Legítimo (< 3 min) — Criar documento com defaults e merge seguro
            const fallbackName = currentUser.displayName || currentUser.email?.split('@')[0] || 'Jogador'
            const fallbackAvatar = DEFAULT_AVATAR.image
            const fallbackAvatarId = STARTER_AVATAR_ID

            // Novo utilizador genuíno: NUNCA herda XP ou moedas do dispositivo
            const initialXp = 0
            const initialLevel = 1

            const defaultProfileData = {
              uid: currentUser.uid,
              displayName: fallbackName,
              name: fallbackName,
              email: currentUser.email || '',
              photoURL: fallbackAvatar,
              avatar: fallbackAvatar,
              avatarId: fallbackAvatarId,
              equippedAvatar: fallbackAvatarId,
              district: '',
              districtLocked: false,
              level: initialLevel,
              xp: initialXp,
              coins: ECONOMY_CONFIG.INITIAL_BONUS_COINS,
              acordas: ECONOMY_CONFIG.INITIAL_BONUS_COINS,
              euros: ECONOMY_CONFIG.INITIAL_BONUS_COINS,
              moedas: ECONOMY_CONFIG.INITIAL_BONUS_COINS,
              title: DEFAULT_STARTER_TITLE_NAME,
              equippedTitle: DEFAULT_STARTER_TITLE_NAME,
              equippedTitleId: DEFAULT_STARTER_TITLE_ID,
              equippedFrame: 'default',
              unlockedFrames: ['default'],
              unlockedAvatars: [...FREE_AVATAR_IDS],
              unlockedAchievements: [],
              claimedAchievements: {},
              badges: ['novico'],
              inventory: {
                avatars: [...FREE_AVATAR_IDS],
                arenas: ['arena_1'],
                titles: [DEFAULT_STARTER_TITLE_ID],
                taunts: ['pack_basico'],
                frames: ['default'],
                utilities: { fiftyFifty: 0, freezeTime: 0, publicVote: 0 },
              },
              equipped: {
                avatar: fallbackAvatar,
                avatarId: fallbackAvatarId,
                title: DEFAULT_STARTER_TITLE_ID,
                titleId: DEFAULT_STARTER_TITLE_ID,
                titleName: DEFAULT_STARTER_TITLE_NAME,
                arena: 'arena_1',
                frameId: 'default',
              },
              consumables: { help5050: 0, freezeTime: 0, publicVote: 0 },
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }

            const publicProfileRef = doc(db, 'publicProfiles', currentUser.uid)
            try {
              const created = await runTransaction(db, async tx => {
                const [current, pub] = await Promise.all([tx.get(userDocRef), tx.get(publicProfileRef)])
                if (current.exists()) return false
                tx.set(userDocRef, defaultProfileData)
                if (!pub.exists()) tx.set(publicProfileRef, {
                uid: currentUser.uid,
                displayName: fallbackName,
                photoURL: fallbackAvatar,
                avatar: fallbackAvatar,
                avatarId: fallbackAvatarId,
                equippedAvatar: fallbackAvatarId,
                'equipped.avatar': fallbackAvatar,
                'equipped.avatarId': fallbackAvatarId,
                district: 'Portugal',
                level: initialLevel,
                xp: initialXp,
                title: DEFAULT_STARTER_TITLE_NAME,
                equippedTitle: DEFAULT_STARTER_TITLE_NAME,
                equippedTitleId: DEFAULT_STARTER_TITLE_ID,
                equippedFrame: 'default',
                updatedAt: serverTimestamp(),
              })
                return true
              })
              if (!created || auth.currentUser?.uid !== currentUser.uid) return
            } catch (createErr) {
              console.warn('[AUTH] Não foi possível criar o perfil inicial:', createErr)
              return
            }

            setProfile({
              uid: currentUser.uid,
              displayName: fallbackName,
              email: currentUser.email || '',
              photoURL: fallbackAvatar,
              district: '',
              districtLocked: false,
              level: initialLevel,
              xp: initialXp,
              coins: ECONOMY_CONFIG.INITIAL_BONUS_COINS,
              acordas: ECONOMY_CONFIG.INITIAL_BONUS_COINS,
              euros: ECONOMY_CONFIG.INITIAL_BONUS_COINS,
              moedas: ECONOMY_CONFIG.INITIAL_BONUS_COINS,
              streak: 0,
              gamesPlayed: 0,
              wins: 0,
              losses: 0,
              correctAnswers: 0,
              incorrectAnswers: 0,
              totalQuestions: 0,
              bestStreak: 0,
              unlockedAchievements: [],
              badges: ['novico'],
              title: DEFAULT_STARTER_TITLE_NAME,
              equippedTitle: DEFAULT_STARTER_TITLE_NAME,
              equippedTitleId: DEFAULT_STARTER_TITLE_ID,
              inventory: {
                avatars: [...FREE_AVATAR_IDS],
                arenas: ['arena_1'],
                titles: [DEFAULT_STARTER_TITLE_ID],
                taunts: ['pack_basico'],
                frames: ['default'],
                utilities: { fiftyFifty: 0, freezeTime: 0, publicVote: 0 },
              },
              equipped: {
                avatar: fallbackAvatar,
                avatarId: fallbackAvatarId,
                title: DEFAULT_STARTER_TITLE_ID,
                arena: 'arena_1',
              },
              consumables: { help5050: 0, freezeTime: 0, publicVote: 0 },
            } as UserProfile)
            setProfileLoading(false)
            setNeedsDistrictSelection(true)
            setAuthStatus('AUTHENTICATED')
          }
        },
        (error) => {
          if (!isVerifiedSession(currentUser.uid)) return
          console.warn('[AUTH] Oscilação transitória no Firestore para UID:', currentUser.uid, error)
          setAuthStatus('FIRESTORE_TEMPORARY_ERROR')

          // Silent retry com backoff exponencial (1s, 2s, 4s, 8s)
          if (firestoreRetryCountRef.current < 4) {
            firestoreRetryCountRef.current += 1
            const delay = Math.min(8000, 1000 * Math.pow(2, firestoreRetryCountRef.current - 1))
            console.log(`[AUTH] A agendar retry silencioso do Firestore (${firestoreRetryCountRef.current}/4) em ${delay}ms`)
            firestoreRetryTimerRef.current = setTimeout(() => {
              if (currentUidRef.current === currentUser.uid) {
                subscribeToUserProfile(currentUser)
              }
            }, delay)
          } else {
            // Após múltiplos retries sem sucesso, mantém perfil em memória e sinaliza erro amigável sem logout
            setProfileError('Ligação momentaneamente lenta. O teu jogo continuará sincronizado.')
            setProfileLoading(false)
          }
        }
      )

      snapshotUnsubRef.current = unsub
    } catch (listenerErr) {
      console.warn('[AUTH] Erro ao iniciar listener Firestore:', listenerErr)
      setProfileLoading(false)
    }
  }, [invalidateExclusiveSession])

  // Firebase identity alone is insufficient: only the server-owned device may play.
  useEffect(() => {
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    let disposed = false
    let observedUid: string | null = null
    const reset = () => {
      clearTimeout(retryTimer)
      retrySessionRef.current = () => {}
      snapshotUnsubRef.current?.()
      snapshotUnsubRef.current = null
      currentUidRef.current = null
      if (firestoreRetryTimerRef.current) clearTimeout(firestoreRetryTimerRef.current)
      setUser(null)
      setProfile(null)
      setProfileError(null)
      setNeedsDistrictSelection(false)
    }
    const unsubscribeAuth = onAuthStateChanged(auth, currentAuthUser => {
      const eligibleUser = currentAuthUser && !currentAuthUser.isAnonymous && !window.location.pathname.startsWith('/auth/callback')
        ? currentAuthUser : null
      // An identical identity notification is not a new sign-in. Keep the
      // current profile, server confirmation and in-flight verification.
      if (eligibleUser && observedUid === eligibleUser.uid) return
      observedUid = eligibleUser?.uid ?? null
      const epoch = ++sessionEpoch.current
      reset()
      if (!eligibleUser) {
        forgetVerifiedSession()
        try { clearForeignAccountCache(window.localStorage, null) } catch {}
        sessionLockedRef.current = false
        setSessionGate(null)
        setProfileLoading(false)
        setAuthStatus('AUTH_UNAUTHENTICATED')
        return
      }
      const restoringUser = eligibleUser
      setProfileLoading(true)
      setAuthStatus('AUTH_INITIALIZING')
      try { clearForeignAccountCache(window.localStorage, restoringUser.uid) } catch {}
      const activate = () => {
        sessionLockedRef.current = false
        setSessionGate(null)
        setUser(restoringUser)
        setAuthStatus('AUTHENTICATED')
        setAuthInitializationError(null)
        subscribeToUserProfile(restoringUser)
      }
      // A recent successful, in-memory server confirmation is sufficient;
      // a cold start or stale lease still requires a real server response.
      if (sessionConfirmationRemaining(getSessionConfirmedAt(restoringUser.uid)) > 0) {
        activate()
        return
      }
      sessionLockedRef.current = true
      setSessionGate('checking')
      let checking = false
      const verify = async () => {
        if (checking || disposed || epoch !== sessionEpoch.current) return
        checking = true
        clearTimeout(retryTimer)
        // Do not turn a recovery notice back into a new startup check on
        // every retry; a temporary failure is a single recovery episode.
        const result = await restoreUserSession(restoringUser)
        checking = false
        if (disposed || epoch !== sessionEpoch.current || auth.currentUser?.uid !== restoringUser.uid) return
        if (result === 'conflict') { invalidateExclusiveSession(restoringUser.uid); return }
        if (result === 'unavailable') {
          setSessionGate('unavailable')
          retryTimer = setTimeout(verify, 5000)
          return
        }
        activate()
      }
      retrySessionRef.current = () => { void verify() }
      void verify()
    }, error => {
      ++sessionEpoch.current
      observedUid = null
      reset()
      setSessionGate(null)
      setAuthInitializationError(error?.message || 'Erro de autenticação')
      setAuthStatus('AUTH_ERROR_REAL')
      setProfileLoading(false)
    })
    return () => {
      disposed = true
      ++sessionEpoch.current
      reset()
      unsubscribeAuth()
    }
  }, [subscribeToUserProfile, invalidateExclusiveSession])

  useEffect(() => {
    if (!user?.uid) return
    let checking = false, disposed = false, failures = 0
    let nextCheck: ReturnType<typeof setTimeout> | undefined
    let deadline: ReturnType<typeof setTimeout> | undefined
    let offlineTimer: ReturnType<typeof setTimeout> | undefined
    const current = () => !disposed && auth.currentUser?.uid === user.uid && !isSessionTerminated()
    const block = () => {
      if(!current())return
      sessionLockedRef.current=true
      setSessionGate('unavailable')
    }
    const armDeadline=()=>{
      clearTimeout(deadline)
      const remaining=sessionConfirmationRemaining(getSessionConfirmedAt(user.uid))
      if(remaining===0)block()
      // A second caller may have refreshed the same lease since this timer
      // was armed. Re-read the authoritative confirmation before blocking.
      else deadline=setTimeout(armDeadline,remaining)
    }
    const schedule=(delay:number)=>{
      clearTimeout(nextCheck)
      if(current())nextCheck=setTimeout(()=>void verify(),delay)
    }
    const verify = async () => {
      if (checking || !current()) return
      clearTimeout(nextCheck)
      checking = true
      // A focus event is not a logout. Keep the currently verified device
      // interactive until its existing short confirmation window expires.
      armDeadline()
      const result = await checkUserSession(user)
      checking = false
      if (!current()) return
      if (result === 'conflict') { invalidateExclusiveSession(user.uid); return }
      if(result === 'active'){
        failures=0
        if(navigator.onLine===false)block()
        else{sessionLockedRef.current=false;setSessionGate(null)}
        armDeadline()
        schedule(SESSION_CHECK_INTERVAL_MS)
      }else{
        failures++
        if(navigator.onLine===false||sessionConfirmationRemaining(getSessionConfirmedAt(user.uid))===0)block()
        // Fast, bounded automatic recovery. No new permission is granted
        // locally; the private lease is still checked by the server.
        schedule(sessionRetryDelay(failures))
      }
    }
    const foreground = () => {
      if (document.visibilityState === 'visible' && shouldCheckSessionOnForeground(getSessionConfirmedAt(user.uid), sessionLockedRef.current)) void verify()
    }
    const online = () => {
      clearTimeout(offlineTimer)
      void verify()
    }
    const offline = () => {
      clearTimeout(offlineTimer)
      offlineTimer=setTimeout(()=>{if(navigator.onLine===false)block()},SESSION_OFFLINE_DEBOUNCE_MS)
    }
    armDeadline()
    schedule(sessionNextCheckDelay(getSessionConfirmedAt(user.uid)))
    retrySessionRef.current = () => { void verify() }
    document.addEventListener('visibilitychange', foreground)
    window.addEventListener('focus', foreground)
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    return () => {
      disposed = true
      clearTimeout(nextCheck)
      clearTimeout(deadline)
      clearTimeout(offlineTimer)
      document.removeEventListener('visibilitychange', foreground)
      window.removeEventListener('focus', foreground)
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
    }
  }, [user?.uid, invalidateExclusiveSession])

  const pathname = usePathname()
  const isGameOrProfileRoute = Boolean(
    pathname?.startsWith('/jogar') ||
    pathname?.startsWith('/perfil') ||
    pathname?.startsWith('/jogo')
  )
  // 4. Heartbeat de Presença Real Robusto e Resiliente (100% Utilizadores Autenticados Reais)
  const lastHeartbeatTimeRef = useRef(0)
  const userRef = useRef(user)
  const profileRef = useRef(profile)
  userRef.current = user
  profileRef.current = profile

  const getPathActivity = useCallback((): RealUserActivity => {
    // A games menu or completed match is not a match in progress.
    if (!getImperativeMatchActive()) return 'browsing'
    const path=typeof window!=='undefined'?window.location.pathname:pathname
    if (path?.startsWith('/jogar/duelo')) return 'duel'
    if (path?.startsWith('/jogar') || path?.startsWith('/jogo')) return 'playing'
    return 'browsing'
  }, [pathname])

  const getActiveGameId = useCallback((): string | null => {
    if (typeof window === 'undefined' || !getImperativeMatchActive()) return null
    try {
      const search = window.location.search
      if (search) {
        const params = new URLSearchParams(search)
        const id = params.get('id') || params.get('game') || params.get('gameId')
        if (id && window.location.pathname.startsWith('/jog')) {
          return id
        }
      }
    } catch {}
    return null
  }, [pathname])

  const triggerHeartbeat = useCallback((force = false) => {
    const currentUser = userRef.current
    if (!currentUser?.uid || !isVerifiedSession(currentUser.uid) || sessionLockedRef.current || document.visibilityState === 'hidden') return

    const now = Date.now()
    if (!force && now - lastHeartbeatTimeRef.current < 8_000) {
      return // Evitar heartbeats com menos de 8s de intervalo
    }

    lastHeartbeatTimeRef.current = now
    const activity = getPathActivity()
    const currentGameId = getActiveGameId()
    const currentPage = typeof window !== 'undefined' ? window.location.pathname : pathname || '/'

    sendRealHeartbeat(currentUser, profileRef.current, {
      activity,
      currentPage,
      currentGameId,
    })
  }, [getPathActivity, getActiveGameId, pathname])

  // Heartbeat imediato quando a rota ou perfil mudam
  useEffect(() => {
    if (user?.uid && sessionGate === null) {
      triggerHeartbeat(true)
    }
  }, [sessionGate, user?.uid, profile?.displayName, profile?.district, profile?.city, profile?.photoURL, pathname, triggerHeartbeat])

  // Gestor de ciclo de vida, temporizador periódico e eventos de foco / visibilidade
  useEffect(() => {
    if (!user?.uid) return

    // Heartbeat inicial forçado
    triggerHeartbeat(true)

    // Heartbeat periódico (25s)
    const interval = setInterval(() => {
      triggerHeartbeat(false)
    }, HEARTBEAT_INTERVAL_MS)

    // Reatividade imediata ao reativar a aba (elimina congelamento por throttling do browser)
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        triggerHeartbeat(true)
      } else {
        void markRealOffline(userRef.current?.uid)
      }
    }

    const handleNetworkOnline = () => {
      console.log('[AUTH] Ligação de rede restaurada - enviando heartbeat forçado.')
      setAuthStatus((prev) => (prev === 'NETWORK_TEMPORARY_ERROR' ? (userRef.current ? 'AUTHENTICATED' : 'AUTH_UNAUTHENTICATED') : prev))
      triggerHeartbeat(true)
    }

    const matchChanged=()=>triggerHeartbeat(true)
    const pageHidden=()=>{void markRealOffline(userRef.current?.uid)}
    window.addEventListener('ap_match_state_change',matchChanged)
    window.addEventListener('ap_route_change',matchChanged)
    window.addEventListener('pagehide',pageHidden)
    document.addEventListener('visibilitychange', handleVisibilityOrFocus)
    window.addEventListener('focus', handleVisibilityOrFocus)
    window.addEventListener('online', handleNetworkOnline)

    return () => {
      clearInterval(interval)
      window.removeEventListener('ap_match_state_change',matchChanged)
      window.removeEventListener('ap_route_change',matchChanged)
      window.removeEventListener('pagehide',pageHidden)
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus)
      window.removeEventListener('focus', handleVisibilityOrFocus)
      window.removeEventListener('online', handleNetworkOnline)
    }
  }, [user?.uid, triggerHeartbeat])

  const authResolved = authStatus !== 'AUTH_INITIALIZING'

  return (
    <AuthContext.Provider
      value={{
        user,
        authResolved,
        authStatus,
        authInitializationError,
        profile: user?.uid && profile?.uid === user.uid ? profile : null,
        profileLoading,
        profileError,
        needsDistrictSelection,
        setNeedsDistrictSelection,
        retryProfile,
        updateProfileLocally,
        refreshProfile,
      }}
    >
      <div style={{ display: 'contents' }} inert={Boolean(sessionGate)} aria-busy={Boolean(sessionGate)}>{children}</div>
      <SessionConnectionNotice
        gate={sessionGate}
        onRetry={() => retrySessionRef.current()}
        onLogout={() => void performLogout('/entrar')}
      />

      {/* MODAL DE SELEÇÃO DE DISTRITO APENAS PARA UTILIZADORES AUTENTICADOS EM /jogar OU /perfil */}
      {needsDistrictSelection && user && isGameOrProfileRoute && (
        <div className="fixed inset-0 z-[9999] bg-slate-950/98 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="bg-slate-900 border-2 border-emerald-500 rounded-3xl p-8 max-w-md w-full text-center shadow-[0_0_50px_rgba(16,185,129,0.3)] space-y-6 animate-in fade-in duration-200">
            <div className="w-16 h-16 bg-emerald-500/20 border border-emerald-500/40 rounded-2xl flex items-center justify-center mx-auto text-3xl">
              📍
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-black text-white uppercase tracking-wider font-display">
                Escolhe o teu Território
              </h2>
              <p className="text-slate-400 text-xs leading-relaxed">
                Para representar a tua região no Ranking Nacional e nos Desafios Locais, escolhe o teu distrito e cidade. Esta escolha é{' '}
                <strong className="text-amber-400">única e definitiva</strong>.
              </p>
            </div>

            {/* Seletor de Distrito */}
            <div className="text-left space-y-1">
              <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                Distrito de Representação *
              </label>
              <select
                id="select-district-input"
                value={selectedDistrictInput}
                onChange={(e) => {
                  const newDist = e.target.value
                  setSelectedDistrictInput(newDist)
                  const cities = getDistrictCities(newDist)
                  setSelectedCityInput(cities[0] || newDist)
                }}
                className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded-xl py-3 px-4 text-white text-sm outline-none cursor-pointer"
              >
                <option value="" disabled>
                  Seleciona o teu distrito ou arquipélago...
                </option>
                {VALID_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {/* Seletor de Cidade */}
            <div className="text-left space-y-1">
              <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                Cidade / Município de Representação *
              </label>
              <select
                id="select-city-input"
                value={selectedCityInput}
                disabled={!selectedDistrictInput}
                onChange={(e) => setSelectedCityInput(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl py-3 px-4 text-white text-sm outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <option value="" disabled>
                  {selectedDistrictInput ? 'Seleciona a tua cidade...' : 'Escolhe primeiro o distrito acima...'}
                </option>
                {selectedDistrictInput &&
                  getDistrictCities(selectedDistrictInput).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
              </select>
            </div>

            <button
              type="button"
              disabled={!selectedDistrictInput || !selectedCityInput || isSubmittingDistrict}
              onClick={async () => {
                const dist = selectedDistrictInput.trim()
                const city = selectedCityInput.trim() || getDefaultCityForDistrict(dist)
                if (!dist || !isValidDistrict(dist)) {
                  alert('Por favor seleciona um distrito válido!')
                  return
                }
                if (!city || !isValidCityForDistrict(dist, city)) {
                  alert('Por favor seleciona uma cidade válida para o distrito escolhido!')
                  return
                }

                setIsSubmittingDistrict(true)
                try {
                  await setDoc(
                    doc(db, 'users', user.uid),
                    {
                      district: dist,
                      city: city,
                      representedDistrict: dist,
                      representedCity: city,
                      districtLocked: true,
                      cityLocked: true,
                      updatedAt: serverTimestamp(),
                    },
                    { merge: true }
                  )

                  await setDoc(
                    doc(db, 'publicProfiles', user.uid),
                    {
                      district: dist,
                      city: city,
                      representedDistrict: dist,
                      representedCity: city,
                      updatedAt: serverTimestamp(),
                    },
                    { merge: true }
                  )

                  if (typeof window !== 'undefined') {
                    localStorage.setItem('user_district', dist)
                    localStorage.setItem('user_represented_district', dist)
                    localStorage.setItem('user_city', city)
                    localStorage.setItem('user_represented_city', city)
                  }

                  setNeedsDistrictSelection(false)
                  setProfile((prev) =>
                    prev
                      ? {
                          ...prev,
                          district: dist,
                          city: city,
                          representedDistrict: dist,
                          representedCity: city,
                          districtLocked: true,
                          cityLocked: true,
                        }
                      : null
                  )
                } catch (e) {
                  console.error('[AUTH] Erro ao gravar território:', e)
                  alert('Erro ao guardar território. Tenta novamente.')
                } finally {
                  setIsSubmittingDistrict(false)
                }
              }}
              className="w-full py-4 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm uppercase tracking-wider shadow-lg shadow-emerald-500/30 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmittingDistrict ? 'A registar...' : 'Confirmar Território e Jogar →'}
            </button>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  )
}

const fallbackAuthState: AuthState = {
  user: null,
  authResolved: false,
  authStatus: 'AUTH_INITIALIZING',
  authInitializationError: null,
  profile: null,
  profileLoading: true,
  profileError: null,
  needsDistrictSelection: false,
  setNeedsDistrictSelection: () => {},
  retryProfile: () => {},
  updateProfileLocally: () => {},
  refreshProfile: async () => {},
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext)
  return context || fallbackAuthState
}

/**
 * Hook oficial canónico de Estado Global de Perfil e XP.
 * Sincronizado em tempo real via Firestore listener em todas as páginas e dispositivos.
 */
export function useUserProfile() {
  const authState = useAuth()
  const xp = typeof authState.profile?.xp === 'number' && !isNaN(authState.profile.xp) ? Math.max(0, authState.profile.xp) : 0
  const progressInfo = calculateLevelProgress(xp)
  const level = progressInfo.currentLevel.level

  return {
    ...authState,
    xp,
    level,
    progressInfo,
  }
}

