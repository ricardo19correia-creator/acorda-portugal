'use client'

import { isPersonalAvatarUrl } from '@/lib/personal-avatar'

import React, { useState, useEffect, useMemo, Suspense } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { 
  ArrowLeft, ArrowRight, Trophy, Zap, Shield, Flame, Award, 
  ShoppingBag, Swords, CheckCircle2, Lock, Sparkles, MapPin, Building2, Check, Plus, Globe, 
  User, UserRound, Edit3, LogOut, Trash2, AlertTriangle, X, MessageSquare, 
  ChevronRight, BarChart3, HelpCircle, Star, Crown, BookOpen, Gift, CheckCheck,
  Mail, Key, RefreshCw, Eye, EyeOff, AlertCircle, ShieldCheck, Coins,
  Settings, Target, TrendingUp
} from 'lucide-react'
import { doc, updateDoc, setDoc, deleteDoc, onSnapshot, getDocs, increment, arrayUnion, query, collection, limit, runTransaction } from 'firebase/firestore'
import { 
  signOut, 
  deleteUser, 
  updateProfile,
  verifyBeforeUpdateEmail,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  sendEmailVerification
} from 'firebase/auth'
import { db, auth } from '@/lib/firebase'
import { useAuth } from '@/components/auth-provider'
import { VaultSessionOnly } from '@/components/vault/VaultSessionOnly'
import { performLogout, handleGoogleLogin } from '@/lib/auth-helpers'
import { UserAvatar } from '@/components/user-avatar'
import { avatarShopList, type AvatarItem } from '@/data/shopAvatars'
import {
  getAvatarById,
  getAvatarImage,
  normalizeAvatarId,
  DEFAULT_AVATAR,
  REAL_AVATARS,
} from '@/lib/avatars'
import { TITLE_SHOP_CATALOG, type TitleItem } from '@/data/shopTitles'
import { ARENA_SHOP_CATALOG, type ArenaItem } from '@/data/shopArenas'
import { TAUNT_PACKS, type TauntPack } from '@/data/tauntPacks'
import { OFFICIAL_EMOTES, DEFAULT_EQUIPPED_EMOTES, getEmoteById, getEmoteRarityBadge, type EmoteItem } from '@/src/data/emotes'
import { ANIMATED_FRAMES, FRAME_ALIASES, getFrameById, type AnimatedFrame } from '@/data/frames'
import { playEmoteSound } from '@/lib/sound-engine'
import { ACHIEVEMENTS_LIST, type AchievementItem, type AchievementCategory } from '@/data/achievements'
import { ArenaEffectsLayer } from '@/components/ArenaEffectsLayer'
import { AppBackground } from '@/components/AppBackground'
import { GlobalBackButton } from '@/components/navigation/GlobalBackButton'
import { DEFAULT_AVATAR_ID, STARTER_AVATAR_ID } from '@/data/constants'
import { calculateLevelProgress } from '@/lib/progression'
import { cn } from '@/lib/utils'
import { equipTitle } from '@/lib/titles-service'
import { subscribeRankings, calculateCompetitiveDivision, DIVISION_COLORS, type CompetitiveDivision } from '@/lib/rankings'
import { calculateDistrictWarTerritories } from '@/lib/district-war'
import {
  MASTER_TITLE_CATALOG,
  DEFAULT_STARTER_TITLE_ID,
  DEFAULT_STARTER_TITLE_NAME,
  resolvePlayerEquippedTitle,
  resolveTitle,
  isTitleOwned,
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
import {
  CANONICAL_PROFILE_CATEGORIES,
  getCanonicalCategoryData,
} from '@/lib/category-registry'
import {
  getUserGameStats,
  getUserCategoryStats,
  getCategoryMasteryTitle,
} from '@/lib/user-stats'
import { PortoLisboaHistoricalCollection } from '@/components/events/PortoLisboaHistoricalCollection'

interface InventoryItem {
  id: string
  name: string
  category: 'avatars' | 'molduras' | 'arenas' | 'titulos' | 'taunts' | 'ajudas'
  description: string
  image?: string
  icon?: string
  badge?: string
  badgeColor?: string
  effect?: string
  price?: number | null
}

const getAvatarBadgeColor = (rarity: string) => {
  switch (rarity) {
    case 'Exclusivo':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40'
    case 'Mítico':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-[0_0_12px_rgba(16,185,129,0.4)]'
    case 'Lendário':
      return 'bg-purple-500/20 text-purple-300 border-purple-500/40'
    case 'Épico':
      return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
    case 'Raro':
      return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
    default:
      return 'bg-slate-500/20 text-slate-300 border-slate-500/40'
  }
}

// Catálogo Global Unificado para cruzamento de inventário
const MASTER_PROFILE_CATALOG: InventoryItem[] = [
  ...avatarShopList.map((a) => ({
    id: a.id,
    name: a.name,
    category: 'avatars' as const,
    description: a.description || 'Avatar temático de Portugal.',
    image: a.image,
    badge: a.rarity,
    badgeColor: getAvatarBadgeColor(a.rarity),
    price: a.price,
  })),
  ...ANIMATED_FRAMES.map((f) => ({
    id: f.id,
    name: f.name,
    category: 'molduras' as const,
    description: f.description,
    badge: f.rarity,
    badgeColor: getAvatarBadgeColor(f.rarity),
    price: f.price,
  })),
  ...ARENA_SHOP_CATALOG.map((ar) => ({
    id: ar.id,
    name: ar.name,
    category: 'arenas' as const,
    description: ar.description,
    image: ar.image,
    icon: ar.icon || '🏟️',
    badge: ar.rarity,
    badgeColor: ar.badgeColor,
    effect: ar.effect,
    price: ar.price,
    width: ar.width,
    height: ar.height,
    aspectRatio: ar.aspectRatio || 1.7917,
  })),
  ...MASTER_TITLE_CATALOG.map((t) => ({
    id: t.id,
    name: t.name,
    category: 'titulos' as const,
    description: t.requirement || 'Título oficial concedido ao jogador.',
    image: '/images/shop/titulo-conquistador.jpg',
    badge: t.rarity,
    badgeColor: t.badgeColor,
    price: t.price,
  })),
]

function PerfilContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialTab = searchParams.get('tab') as 'inventario' | 'estatisticas' | 'conquistas' | 'historico' | null

  const { user, profile, profileLoading, authResolved } = useAuth()
  const [mounted, setMounted] = useState(false)
  const [nationalRank, setNationalRank] = useState<number | null>(null)
  const [districtRank, setDistrictRank] = useState<number | null>(null)
  const [cityRank, setCityRank] = useState<number | null>(null)
  const [districtKing, setDistrictKing] = useState<string | null>(null)
  const [totalOfficialQuestions, setTotalOfficialQuestions] = useState<number | null>(null)

  useEffect(() => {
    let isMounted = true
    fetch('/api/questions/count')
      .then((res) => res.json())
      .then((data) => {
        if (isMounted && data?.success && typeof data?.count === 'number') {
          setTotalOfficialQuestions(data.count)
        }
      })
      .catch(() => {})
    return () => {
      isMounted = false
    }
  }, [])

  // Redirecionamento de utilizadores não autenticados
  useEffect(() => {
    if (authResolved && !user) {
      router.push('/entrar?redirect=/perfil')
    }
  }, [authResolved, user, router])
  
  // Perfil Base (100% Dinâmico do Firestore / Auth)
  const [displayName, setDisplayName] = useState<string>(() => profile?.displayName || user?.displayName || user?.email?.split('@')[0] || '')
  const [district, setDistrict] = useState<string>(() => profile?.district || '')
  const [city, setCity] = useState<string>(() => (profile as any)?.city || '')
  const [avatar, setAvatar] = useState<string>(() => getAvatarImage((profile as any)?.equipped?.avatar || (profile as any)?.avatar || profile?.photoURL || (typeof window !== 'undefined' ? localStorage.getItem('user_equipped_avatar') : null) || DEFAULT_AVATAR.image))
  const [equippedAvatarId, setEquippedAvatarId] = useState<string>(() => normalizeAvatarId((profile as any)?.equippedAvatar || (profile as any)?.avatarId || (typeof window !== 'undefined' ? localStorage.getItem('equipped_avatar_id') : null)))
  const [equippedFrame, setEquippedFrame] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('user_equipped_frame')
      if (stored && !getFrameById(stored)) {
        localStorage.removeItem('user_equipped_frame')
        return null
      }
      return stored
    }
    const profileFrame = (profile as any)?.equippedFrame || (profile as any)?.equipped?.frameId
    return profileFrame && getFrameById(profileFrame) ? profileFrame : null
  })
  const [arena, setArena] = useState<string>(() => (profile as any)?.equippedArena || (profile as any)?.equipped?.arena || 'arena_1')
  const [equippedTitleId, setEquippedTitleId] = useState<string>(() => (profile as any)?.equippedTitleId || (typeof window !== 'undefined' ? localStorage.getItem('equipped_title_id') || DEFAULT_STARTER_TITLE_ID : DEFAULT_STARTER_TITLE_ID))
  const [title, setTitle] = useState<string>(() => (profile as any)?.equippedTitle || (profile as any)?.title || (typeof window !== 'undefined' ? localStorage.getItem('equipped_title') || DEFAULT_STARTER_TITLE_NAME : DEFAULT_STARTER_TITLE_NAME))
  const [equippedEmotes, setEquippedEmotes] = useState<string[]>(DEFAULT_EQUIPPED_EMOTES)
  const [testingEmoteId, setTestingEmoteId] = useState<string | null>(null)
  const [userCoins, setUserCoins] = useState<number>(() => profile?.coins ?? profile?.euros ?? 0)
  // XP e Nível canónicos e globais sincronizados em tempo real a partir do AuthProvider / Firestore
  const [realtimeXp, setRealtimeXp] = useState<number | null>(null)
  const cachedLocalXp = useMemo(() => {
    try {
      const raw = typeof window !== 'undefined' ? localStorage.getItem('user_xp') : null
      const n = Number(raw)
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
    } catch {
      return 0
    }
  }, [])
  const profileXp = extractUserXp(profile, 0)
  const userXp = realtimeXp !== null ? realtimeXp : (profile ? profileXp : cachedLocalXp)
  const progressInfo = calculateLevelProgress(userXp)
  const userLevel = progressInfo.currentLevel.level

  // Abas Principais & Sub-Filtros Estruturados
  const [activeTab, setActiveTab] = useState<'progressao' | 'rankings' | 'estatisticas' | 'conquistas' | 'colecao' | 'historico'>(
    initialTab === 'conquistas'
      ? 'conquistas'
      : initialTab === 'estatisticas'
      ? 'estatisticas'
      : initialTab === 'historico'
      ? 'historico'
      : initialTab === 'inventario'
      ? 'colecao'
      : 'progressao'
  )
  const [inventoryFilter, setInventoryFilter] = useState<'todos' | 'avatars' | 'molduras' | 'arenas' | 'titulos' | 'taunts' | 'ajudas'>('todos')
  const [achievementCategory, setAchievementCategory] = useState<AchievementCategory>('todas')
  
  // Histórico de Compras Oficiais (Google Play)
  const [historicoSubTab, setHistoricoSubTab] = useState<'duelos' | 'compras'>('duelos')
  const [purchaseHistory, setPurchaseHistory] = useState<any[]>([])
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)

  const fetchPurchaseHistory = async () => {
    if (!user) return
    setIsLoadingHistory(true)
    setHistoryError(null)
    try {
      const token = await user.getIdToken().catch(() => null)
      const res = await fetch('/api/billing/google-play/history', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      const data = await res.json()
      if (res.ok && data.success) {
        setPurchaseHistory(data.transactions || [])
      } else {
        setHistoryError(data.error || 'Não foi possível obter o histórico.')
      }
    } catch (err: any) {
      setHistoryError(err?.message || 'Erro de ligação.')
    } finally {
      setIsLoadingHistory(false)
    }
  }

  useEffect(() => {
    if (activeTab === 'historico' && historicoSubTab === 'compras' && user?.uid) {
      fetchPurchaseHistory()
    }
  }, [activeTab, historicoSubTab, user?.uid])

  // Conquistas Reclamadas
  const [claimedAchievements, setClaimedAchievements] = useState<Record<string, boolean>>({})

  // Consumíveis & Inventário Reais (Zero por defeito se não adquiridos)
  const [consumables, setConsumables] = useState<{ help5050: number; freezeTime: number; publicVote: number; hints: number }>(() => {
    const invData = extractUserInventory(profile)
    return {
      help5050: invData.utilities.fiftyFifty,
      freezeTime: invData.utilities.freezeTime,
      publicVote: invData.utilities.publicVote,
      hints: 0,
    }
  })
  const [inventory, setInventory] = useState<{ avatars: string[]; frames: string[]; arenas: string[]; titles: string[]; taunts: string[] }>(() => {
    return {
      avatars: Array.isArray((profile as any)?.inventory?.avatars) && (profile as any).inventory.avatars.length > 0 ? (profile as any).inventory.avatars : [DEFAULT_AVATAR_ID],
      frames: Array.isArray((profile as any)?.inventory?.frames) ? (profile as any).inventory.frames : ['default'],
      arenas: Array.isArray((profile as any)?.inventory?.arenas) && (profile as any).inventory.arenas.length > 0 ? (profile as any).inventory.arenas : ['arena_1'],
      titles: Array.isArray((profile as any)?.inventory?.titles) && (profile as any).inventory.titles.length > 0 ? (profile as any).inventory.titles : ['tit_novico'],
      taunts: Array.isArray((profile as any)?.inventory?.taunts) ? (profile as any).inventory.taunts : ['pack_basico'],
    }
  })
  const [unlockedItems, setUnlockedItems] = useState<string[]>(() => [
    DEFAULT_AVATAR_ID,
    'arena_1',
    'tit_novico',
    ...((profile as any)?.inventory?.avatars || []),
    ...((profile as any)?.inventory?.arenas || []),
    ...((profile as any)?.inventory?.titles || []),
    ...((profile as any)?.inventory?.taunts || []),
  ])

  // Modais de Ação
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('')
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [needsReauth, setNeedsReauth] = useState(false)
  const [isSavingEdit, setIsSavingEdit] = useState(false)

  // Identificação do Provedor de Conta (Google vs Email/Password)
  const isGoogleUser = useMemo(() => {
    return user?.providerData?.some((p) => p.providerId === 'google.com') || false
  }, [user])

  // Verificação de Email
  const [isSendingVerification, setIsSendingVerification] = useState(false)
  const [verificationSentMessage, setVerificationSentMessage] = useState<string | null>(null)
  const [verificationError, setVerificationError] = useState<string | null>(null)

  // Modal: Alterar Email
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false)
  const [newEmail, setNewEmail] = useState('')
  const [confirmNewEmail, setConfirmNewEmail] = useState('')
  const [emailCurrentPassword, setEmailCurrentPassword] = useState('')
  const [emailLoading, setEmailLoading] = useState(false)
  const [emailSuccessMessage, setEmailSuccessMessage] = useState<string | null>(null)
  const [emailErrorMessage, setEmailErrorMessage] = useState<string | null>(null)
  const [emailRequiresRecentLogin, setEmailRequiresRecentLogin] = useState(false)

  // Modal: Alterar Palavra-passe
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [passwordLoading, setPasswordLoading] = useState(false)
  const [passwordSuccessMessage, setPasswordSuccessMessage] = useState<string | null>(null)
  const [passwordErrorMessage, setPasswordErrorMessage] = useState<string | null>(null)
  const [showCurrentPass, setShowCurrentPass] = useState(false)
  const [showNewPass, setShowNewPass] = useState(false)
  const [showConfirmPass, setShowConfirmPass] = useState(false)

  // Tradução amigável de erros de segurança de conta
  const mapAccountError = (error: any): string => {
    const code = error?.code || ''
    const message = error?.message || ''

    if (code === 'auth/requires-recent-login') {
      return 'Por segurança, confirma novamente a tua palavra-passe atual.'
    }
    if (code === 'auth/email-already-in-use') {
      return 'Esse email já está associado a outra conta.'
    }
    if (code === 'auth/invalid-email') {
      return 'Introduz um email válido.'
    }
    if (code === 'auth/weak-password') {
      return 'A palavra-passe não cumpre os requisitos de segurança (mínimo 6 caracteres).'
    }
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      return 'A palavra-passe atual está incorreta.'
    }
    if (code === 'auth/too-many-requests') {
      return 'Foram feitas demasiadas tentativas. Tenta novamente mais tarde.'
    }

    return message || 'Ocorreu um erro ao processar o pedido.'
  }

  // Reenviar email de verificação
  const handleSendVerification = async () => {
    if (!auth.currentUser) return
    setVerificationError(null)
    setVerificationSentMessage(null)
    setIsSendingVerification(true)

    try {
      await sendEmailVerification(auth.currentUser)
      setVerificationSentMessage('Email de verificação enviado! Verifica a tua caixa de correio.')
    } catch (err: any) {
      setVerificationError(mapAccountError(err))
    } finally {
      setIsSendingVerification(false)
    }
  }

  // Alterar Email
  const handleUpdateEmail = async (e: React.FormEvent) => {
    e.preventDefault()
    setEmailErrorMessage(null)
    setEmailSuccessMessage(null)

    const cleanNewEmail = newEmail.trim()
    const cleanConfirmNewEmail = confirmNewEmail.trim()

    if (!cleanNewEmail || !cleanConfirmNewEmail) {
      setEmailErrorMessage('Preenche todos os campos de email.')
      return
    }

    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!EMAIL_REGEX.test(cleanNewEmail)) {
      setEmailErrorMessage('Introduz um email válido.')
      return
    }

    if (cleanNewEmail.toLowerCase() !== cleanConfirmNewEmail.toLowerCase()) {
      setEmailErrorMessage('Os dois endereços de email não coincidem.')
      return
    }

    if (!auth.currentUser) {
      setEmailErrorMessage('Sessão expirada. Volta a entrar.')
      return
    }

    if (cleanNewEmail.toLowerCase() === auth.currentUser.email?.toLowerCase()) {
      setEmailErrorMessage('O novo email deve ser diferente do email atual.')
      return
    }

    setEmailLoading(true)

    try {
      if (emailCurrentPassword && auth.currentUser.email) {
        try {
          const credential = EmailAuthProvider.credential(auth.currentUser.email, emailCurrentPassword)
          await reauthenticateWithCredential(auth.currentUser, credential)
        } catch (reauthErr: any) {
          setEmailErrorMessage(mapAccountError(reauthErr))
          setEmailLoading(false)
          return
        }
      }

      await verifyBeforeUpdateEmail(auth.currentUser, cleanNewEmail)
      setEmailSuccessMessage('Enviámos um email de confirmação para o teu novo endereço.')
      setNewEmail('')
      setConfirmNewEmail('')
      setEmailCurrentPassword('')
      setEmailRequiresRecentLogin(false)
    } catch (err: any) {
      if (err?.code === 'auth/requires-recent-login') {
        setEmailRequiresRecentLogin(true)
        setEmailErrorMessage('Por segurança, introduz a tua palavra-passe atual para confirmar a alteração.')
      } else {
        setEmailErrorMessage(mapAccountError(err))
      }
    } finally {
      setEmailLoading(false)
    }
  }

  // Alterar Palavra-passe
  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPasswordErrorMessage(null)
    setPasswordSuccessMessage(null)

    const cleanCurrent = currentPassword
    const cleanNew = newPassword
    const cleanConfirm = confirmNewPassword

    if (!cleanCurrent) {
      setPasswordErrorMessage('Introduz a tua palavra-passe atual.')
      return
    }

    if (!cleanNew || !cleanConfirm) {
      setPasswordErrorMessage('Preenche a nova palavra-passe e a sua confirmação.')
      return
    }

    if (cleanNew.length < 6) {
      setPasswordErrorMessage('A nova palavra-passe deve conter pelo menos 6 caracteres.')
      return
    }

    if (cleanNew !== cleanConfirm) {
      setPasswordErrorMessage('A nova palavra-passe e a confirmação não coincidem.')
      return
    }

    if (cleanNew === cleanCurrent) {
      setPasswordErrorMessage('A nova palavra-passe não pode ser igual à atual.')
      return
    }

    if (!auth.currentUser || !auth.currentUser.email) {
      setPasswordErrorMessage('Sessão expirada. Volta a entrar.')
      return
    }

    setPasswordLoading(true)

    try {
      const credential = EmailAuthProvider.credential(auth.currentUser.email, cleanCurrent)
      await reauthenticateWithCredential(auth.currentUser, credential)
      await updatePassword(auth.currentUser, cleanNew)

      setPasswordSuccessMessage('Palavra-passe alterada com sucesso.')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
    } catch (err: any) {
      setPasswordErrorMessage(mapAccountError(err))
    } finally {
      setPasswordLoading(false)
    }
  }

  // Formulário do Modal de Edição
  const [editName, setEditName] = useState('')
  const [editDistrict, setEditDistrict] = useState('Lisboa')
  const [editAvatar, setEditAvatar] = useState(DEFAULT_AVATAR.image)
  const [editAvatarId, setEditAvatarId] = useState(DEFAULT_AVATAR.id)

  const [toastMessage, setToastMessage] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3000)
  }

  useEffect(() => {
    setMounted(true)
    // Sincronizar Posição no Ranking Nacional, Distrital e Cidade em Tempo Real
    let unsubscribeRankings: (() => void) | undefined
    if (user?.uid) {
      try {
        unsubscribeRankings = subscribeRankings(
          'all',
          'xp',
          (players) => {
            const userUid = user.uid
            const uDist = (profile?.district || district || 'Portugal').toLowerCase()
            const uCity = ((profile as any)?.city || city || '').toLowerCase()

            // 1. Posição Nacional
            const natIndex = players.findIndex((p) => p.uid === userUid)
            setNationalRank(natIndex >= 0 ? natIndex + 1 : 1)

            // 2. Posição Distrital
            const distPlayers = players.filter((p) => (p.district || '').toLowerCase() === uDist)
            const dIndex = distPlayers.findIndex((p) => p.uid === userUid)
            setDistrictRank(dIndex >= 0 ? dIndex + 1 : 1)

            // 3. Posição na Cidade
            if (uCity) {
              const cityPlayers = players.filter((p) => ((p as any)?.city || '').toLowerCase() === uCity)
              const cIndex = cityPlayers.findIndex((p) => p.uid === userUid)
              setCityRank(cIndex >= 0 ? cIndex + 1 : 1)
            } else {
              setCityRank(1)
            }

            // 4. Rei do Território Distrital
            const territories = calculateDistrictWarTerritories(players)
            const myTerritory = territories.find((t) => t.name.toLowerCase() === uDist)
            setDistrictKing(myTerritory?.king?.displayName || null)
          },
          100
        )
      } catch (e) {
        console.warn('[PERFIL] Aviso na subscrição de rankings:', e)
      }
    }

    const syncProfile = () => {
      try {
        const savedName = profile?.displayName || user?.displayName || user?.email?.split('@')[0] || (typeof window !== 'undefined' ? localStorage.getItem('user_display_name') : null) || 'Conta'
        setDisplayName(savedName)

        const savedDistrict = profile?.district || (typeof window !== 'undefined' ? localStorage.getItem('user_district') : null) || 'Portugal'
        setDistrict(savedDistrict)

        const rawSavedAvatar = (profile as any)?.equipped?.avatar || (profile as any)?.avatar || profile?.photoURL || (typeof window !== 'undefined' ? localStorage.getItem('user_equipped_avatar') : null) || DEFAULT_AVATAR.image
        const resolvedSavedAvatar = getAvatarImage(rawSavedAvatar)
        setAvatar(resolvedSavedAvatar)

        const rawSavedAvatarId = (profile as any)?.equippedAvatar || (profile as any)?.avatarId || (typeof window !== 'undefined' ? localStorage.getItem('equipped_avatar_id') : null) || rawSavedAvatar
        const resolvedSavedAvatarId = normalizeAvatarId(rawSavedAvatarId)
        setEquippedAvatarId(resolvedSavedAvatarId)

        const savedArena = (profile as any)?.equippedArena || (profile as any)?.equipped?.arena || (typeof window !== 'undefined' ? localStorage.getItem('equipped_arena') : null) || 'arena_1'
        if (savedArena) setArena(savedArena)

        const savedEmotes = typeof window !== 'undefined' ? localStorage.getItem('equipped_emotes') : null
        if (savedEmotes) {
          try { setEquippedEmotes(JSON.parse(savedEmotes)) } catch {}
        }
        const savedTitle = (profile as any)?.equippedTitle || profile?.equipped?.title || (profile as any)?.title || (typeof window !== 'undefined' ? localStorage.getItem('equipped_title') : null) || DEFAULT_STARTER_TITLE_NAME
        if (savedTitle) setTitle(savedTitle)

        const savedCoins = typeof window !== 'undefined' ? Number(localStorage.getItem('user_coins') || localStorage.getItem('user_euros') || 0) : 0
        const liveBalance = profile?.coins !== undefined ? profile.coins : profile?.euros !== undefined ? profile.euros : savedCoins
        setUserCoins(liveBalance)

        if (profile?.claimedAchievements) {
          setClaimedAchievements(profile.claimedAchievements)
        }
        const invData = extractUserInventory(profile)
        setConsumables({
          help5050: invData.utilities.fiftyFifty,
          freezeTime: invData.utilities.freezeTime,
          publicVote: invData.utilities.publicVote,
          hints: 0,
        })
        if (profile?.inventory) {
          const invData = extractUserInventory(profile)
          setInventory({
            avatars: invData.avatars,
            frames: invData.frames,
            arenas: invData.arenas,
            titles: invData.titles,
            taunts: invData.taunts,
          })
          setUnlockedItems(Array.from(new Set([
            ...invData.avatars,
            ...invData.frames,
            ...invData.arenas,
            ...invData.titles,
            ...invData.taunts,
          ])))
        }
      } catch (err) {
        console.error(err)
      }
    }

    syncProfile()

    // Firestore Realtime Listener
    const targetUid = user?.uid || auth.currentUser?.uid
    let unsubscribeSnapshot: (() => void) | undefined
    if (targetUid) {
      try {
        const userRef = doc(db, 'users', targetUid)
        unsubscribeSnapshot = onSnapshot(
          userRef,
          (snap) => {
            if (snap.exists()) {
              const data = snap.data()
              const coinsVal = extractUserCoins(data)
              const liveXp = extractUserXp(data)
              const liveLevel = extractUserLevel(data, liveXp)
              const invData = extractUserInventory(data)
              const equippedData = extractUserEquipped(data, liveXp)

              safeSyncLog('PERFIL_SNAPSHOT', {
                uid: targetUid,
                coins: coinsVal,
                xp: liveXp,
                level: liveLevel,
                fromCache: snap.metadata.fromCache,
              })

              if (data.displayName || data.name) {
                const n = data.displayName || data.name
                setDisplayName(n)
                localStorage.setItem('user_display_name', n)
              }
              if (data.district) {
                setDistrict(data.district)
                localStorage.setItem('user_district', data.district)
              }
              setUserCoins(coinsVal)
              localStorage.setItem('user_coins', String(coinsVal))
              localStorage.setItem('user_euros', String(coinsVal))

              setRealtimeXp(liveXp)
              localStorage.setItem('user_xp', String(liveXp))
              localStorage.setItem('user_level', String(liveLevel))

              if (data.claimedAchievements) {
                setClaimedAchievements(data.claimedAchievements)
                localStorage.setItem('user_claimed_achievements', JSON.stringify(data.claimedAchievements))
              }
              setConsumables({
                help5050: invData.utilities.fiftyFifty,
                freezeTime: invData.utilities.freezeTime,
                publicVote: invData.utilities.publicVote,
                hints: 0,
              })
              localStorage.setItem('user_consumables', JSON.stringify(invData.utilities))

              if (equippedData.avatarImage && !equippedData.avatarImage.includes('moldura')) {
                setAvatar(equippedData.avatarImage)
                setEquippedAvatarId(equippedData.avatarId)
                localStorage.setItem('user_equipped_avatar', equippedData.avatarImage)
                localStorage.setItem('equipped_avatar_id', equippedData.avatarId)
              }
              if (equippedData.frameId) {
                if (getFrameById(equippedData.frameId)) {
                  setEquippedFrame(equippedData.frameId)
                  localStorage.setItem('user_equipped_frame', equippedData.frameId)
                } else {
                  setEquippedFrame(null)
                  localStorage.removeItem('user_equipped_frame')
                }
              }
              if (equippedData.arenaId) {
                setArena(equippedData.arenaId)
                localStorage.setItem('equipped_arena', equippedData.arenaId)
              }
              if (data.equippedEmotes || data.equipped?.emotes) {
                const em = data.equipped?.emotes || data.equippedEmotes
                if (Array.isArray(em)) {
                  setEquippedEmotes(em)
                  localStorage.setItem('equipped_emotes', JSON.stringify(em))
                }
              }
              setEquippedTitleId(equippedData.titleId)
              setTitle(equippedData.titleName)
              localStorage.setItem('equipped_title_id', equippedData.titleId)
              localStorage.setItem('equipped_title', equippedData.titleName)

              setInventory({
                avatars: invData.avatars,
                frames: invData.frames,
                arenas: invData.arenas,
                titles: invData.titles,
                taunts: invData.taunts,
              })
              setUnlockedItems(
                Array.from(
                  new Set([
                    ...invData.avatars,
                    ...invData.frames,
                    ...invData.arenas,
                    ...invData.titles,
                    ...invData.taunts,
                  ]),
                ),
              )
            }
          },
          (err) => {
            console.warn('[PERFIL] Aviso transitório no snapshot do utilizador:', err)
          },
        )
      } catch (e) {
        console.error('[PERFIL] Erro no listener do Firestore:', e)
      }
    }

    window.addEventListener('avatarChanged', syncProfile)
    window.addEventListener('frameChanged', syncProfile)
    window.addEventListener('arenaChanged', syncProfile)
    window.addEventListener('titleChanged', syncProfile)
    window.addEventListener('consumables_updated', syncProfile)
    window.addEventListener('inventory_updated', syncProfile)
    window.addEventListener('balance_updated', syncProfile)
    window.addEventListener('profile_updated', syncProfile)
    window.addEventListener('storage', syncProfile)

    return () => {
      if (unsubscribeRankings) unsubscribeRankings()
      if (unsubscribeSnapshot) unsubscribeSnapshot()
      window.removeEventListener('avatarChanged', syncProfile)
      window.removeEventListener('frameChanged', syncProfile)
      window.removeEventListener('arenaChanged', syncProfile)
      window.removeEventListener('titleChanged', syncProfile)
      window.removeEventListener('consumables_updated', syncProfile)
      window.removeEventListener('inventory_updated', syncProfile)
      window.removeEventListener('balance_updated', syncProfile)
      window.removeEventListener('profile_updated', syncProfile)
      window.removeEventListener('storage', syncProfile)
    }
  }, [user?.uid])

  // Ação de Equipar / Desequipar Provocações nos 4 Atalhos Rápidos 1v1
  const handleEquipEmote = async (emoteId: string) => {
    let updated = [...equippedEmotes]
    if (updated.includes(emoteId)) return
    if (updated.length >= 4) {
      updated = [emoteId, updated[0], updated[1], updated[2]]
      showToast('Provocação equipada nos teus 4 atalhos!')
    } else {
      updated.push(emoteId)
      showToast('Provocação adicionada aos teus atalhos de 1v1!')
    }
    const emoteItem = getEmoteById(emoteId)
    if (emoteItem) playEmoteSound(emoteItem.label)
    setEquippedEmotes(updated)
    localStorage.setItem('equipped_emotes', JSON.stringify(updated))
    localStorage.setItem('equipped_taunts', JSON.stringify(updated))
    if (auth.currentUser) {
      try {
        await updateDoc(doc(db, 'users', auth.currentUser.uid), {
          equippedEmotes: updated,
          'equipped.emotes': updated,
          equippedTaunts: updated,
          'equipped.taunts': updated,
        })
      } catch (e) {
        console.error(e)
      }
    }
    window.dispatchEvent(new Event('emotesChanged'))
    window.dispatchEvent(new Event('inventory_updated'))
  }

  const handleUnequipEmote = async (emoteId: string) => {
    if (equippedEmotes.length <= 1) {
      showToast('Precisas de manter pelo menos 1 provocação equipada!')
      return
    }
    const updated = equippedEmotes.filter((id) => id !== emoteId)
    setEquippedEmotes(updated)
    localStorage.setItem('equipped_emotes', JSON.stringify(updated))
    localStorage.setItem('equipped_taunts', JSON.stringify(updated))
    if (auth.currentUser) {
      try {
        await updateDoc(doc(db, 'users', auth.currentUser.uid), {
          equippedEmotes: updated,
          'equipped.emotes': updated,
          equippedTaunts: updated,
          'equipped.taunts': updated,
        })
      } catch (e) {
        console.error(e)
      }
    }
    window.dispatchEvent(new Event('emotesChanged'))
    window.dispatchEvent(new Event('inventory_updated'))
    showToast('Provocação desequipada do atalho.')
  }

  // Ação de Equipar Cosmético Universal
  const handleEquipItem = async (item: InventoryItem) => {
    if (item.category === 'avatars') {
      const imgToSet = getAvatarImage(item.image || item.id)
      const idToSet = normalizeAvatarId(item.id)

      const isFree = idToSet === STARTER_AVATAR_ID || idToSet === DEFAULT_AVATAR_ID
      const isOwned = isFree || inventory.avatars.includes(idToSet) || unlockedItems.includes(idToSet)
      if (!isOwned) {
        showToast('Não possuis este avatar no teu inventário!')
        return
      }

      setAvatar(imgToSet)
      setEquippedAvatarId(idToSet)
      localStorage.setItem('user_equipped_avatar', imgToSet)
      localStorage.setItem('user_equipped_avatar_id', idToSet)
      localStorage.setItem('equipped_avatar_id', idToSet)
      if (auth.currentUser) {
        try {
          await updateDoc(doc(db, 'users', auth.currentUser.uid), {
            equippedAvatar: idToSet,
            avatarId: idToSet,
            'equipped.avatar': imgToSet,
            'equipped.avatarId': idToSet,
            avatar: imgToSet,
            photoURL: imgToSet,
          })
          await setDoc(doc(db, 'publicProfiles', auth.currentUser.uid), {
            photoURL: imgToSet,
            avatar: imgToSet,
            avatarId: idToSet,
            'equipped.avatar': imgToSet,
            equippedAvatar: idToSet,
          }, { merge: true })
        } catch (e) {
          console.error(e)
        }
      }
      window.dispatchEvent(new Event('avatarChanged'))
      window.dispatchEvent(new Event('inventory_updated'))
      window.dispatchEvent(new Event('storage'))
      showToast(`Avatar "${item.name}" equipado com sucesso!`)
    } else if (item.category === 'molduras') {
      const isCurrentlyEquipped = equippedFrame === item.id || (equippedFrame ? FRAME_ALIASES[equippedFrame] === item.id : false)
      if (isCurrentlyEquipped) {
        setEquippedFrame(null)
        localStorage.removeItem('user_equipped_frame')
        if (auth.currentUser) {
          try {
            await updateDoc(doc(db, 'users', auth.currentUser.uid), {
              equippedFrame: null,
              'equipped.frameId': null,
            })
            await setDoc(doc(db, 'publicProfiles', auth.currentUser.uid), {
              equippedFrame: null,
              'equipped.frameId': null,
            }, { merge: true })
          } catch (e) {
            console.error(e)
          }
        }
        window.dispatchEvent(new Event('frameChanged'))
        window.dispatchEvent(new Event('inventory_updated'))
        showToast(`Moldura "${item.name}" desequipada!`)
      } else {
        setEquippedFrame(item.id)
        localStorage.setItem('user_equipped_frame', item.id)
        if (auth.currentUser) {
          try {
            await updateDoc(doc(db, 'users', auth.currentUser.uid), {
              equippedFrame: item.id,
              'equipped.frameId': item.id,
            })
            await setDoc(doc(db, 'publicProfiles', auth.currentUser.uid), {
              equippedFrame: item.id,
              'equipped.frameId': item.id,
            }, { merge: true })
          } catch (e) {
            console.error(e)
          }
        }
        window.dispatchEvent(new Event('frameChanged'))
        window.dispatchEvent(new Event('inventory_updated'))
        showToast(`Moldura "${item.name}" equipada no teu avatar!`)
      }
    } else if (item.category === 'arenas') {
      setArena(item.id)
      localStorage.setItem('equipped_arena', item.id)
      if (item.image) localStorage.setItem('equipped_arena_image', item.image)
      if (auth.currentUser) {
        try {
          await updateDoc(doc(db, 'users', auth.currentUser.uid), {
            equippedArena: item.id,
            'equipped.arena': item.id,
          })
        } catch (e) {
          console.error(e)
        }
      }
      window.dispatchEvent(new Event('arenaChanged'))
      showToast(`Arena "${item.name}" equipada no jogo!`)
    } else if (item.category === 'titulos') {
      const cleanName = sanitizeTitleName(item.name)
      setEquippedTitleId(item.id)
      setTitle(cleanName)
      if (auth.currentUser) {
        const res = await equipTitle(auth.currentUser.uid, item.id)
        showToast(res.message)
      } else {
        showToast(`Título «${cleanName}» ativado no perfil!`)
      }
    }

    window.dispatchEvent(new Event('inventory_updated'))
  }

  // Ação de Reclamar Recompensa de Conquista
  const handleClaimAchievement = async (ach: AchievementItem) => {
    if (claimedAchievements[ach.id]) return

    const updatedClaimed = { ...claimedAchievements, [ach.id]: true }
    setClaimedAchievements(updatedClaimed)
    localStorage.setItem('user_claimed_achievements', JSON.stringify(updatedClaimed))

    // 1. Coins
    if (ach.reward.coins > 0) {
      setUserCoins((prev) => {
        const next = prev + ach.reward.coins
        localStorage.setItem('user_coins', String(next))
        localStorage.setItem('user_euros', String(next))
        return next
      })
    }

    // 2. Utilities
    if (ach.reward.utilities) {
      const f50 = ach.reward.utilities.fiftyFifty || 0
      const fz = ach.reward.utilities.freezeTime || 0
      const pv = (ach.reward.utilities as any).publicVote || 0
      const ht = (ach.reward.utilities as any).hints || 0
      setConsumables((prev) => {
        const next = {
          help5050: prev.help5050 + f50,
          freezeTime: prev.freezeTime + fz,
          publicVote: (prev.publicVote || 0) + pv,
          hints: (prev.hints || 0) + ht,
        }
        localStorage.setItem('user_consumables', JSON.stringify(next))
        return next
      })
    }

    // 3. Titles
    if (ach.reward.title) {
      setInventory((prev) => ({
        ...prev,
        titles: Array.from(new Set([...prev.titles, ach.reward.title!])),
      }))
      setUnlockedItems((prev) => Array.from(new Set([...prev, ach.reward.title!])))
    }

    // 4. Firestore Sync Atómico e Idempotente via Transação
    if (auth.currentUser) {
      try {
        const userRef = doc(db, 'users', auth.currentUser.uid)
        await runTransaction(db, async (transaction) => {
          const userSnap = await transaction.get(userRef)
          if (!userSnap.exists()) return
          const uData = userSnap.data()
          if (uData.claimedAchievements?.[ach.id]) {
            console.log('[PERFIL] Conquista já reclamada no Firestore:', ach.id)
            return
          }

          const updatePayload: any = {
            [`claimedAchievements.${ach.id}`]: true,
            coins: increment(ach.reward.coins),
            acordas: increment(ach.reward.coins),
            euros: increment(ach.reward.coins),
            moedas: increment(ach.reward.coins),
          }
          if (ach.reward.utilities?.fiftyFifty) {
            updatePayload['inventory.utilities.fiftyFifty'] = increment(ach.reward.utilities.fiftyFifty)
            updatePayload['consumables.help5050'] = increment(ach.reward.utilities.fiftyFifty)
          }
          if (ach.reward.utilities?.freezeTime) {
            updatePayload['inventory.utilities.freezeTime'] = increment(ach.reward.utilities.freezeTime)
            updatePayload['consumables.freezeTime'] = increment(ach.reward.utilities.freezeTime)
          }
          if ((ach.reward.utilities as any)?.publicVote) {
            updatePayload['inventory.utilities.publicVote'] = increment((ach.reward.utilities as any).publicVote)
            updatePayload['consumables.publicVote'] = increment((ach.reward.utilities as any).publicVote)
          }
          if ((ach.reward.utilities as any)?.hints) {
            updatePayload['inventory.utilities.hints'] = increment((ach.reward.utilities as any).hints)
            updatePayload['consumables.hints'] = increment((ach.reward.utilities as any).hints)
          }
          if (ach.reward.title) {
            updatePayload['inventory.titles'] = arrayUnion(ach.reward.title)
          }
          transaction.set(userRef, updatePayload, { merge: true })
        })
      } catch (e) {
        console.error('[PERFIL] Erro ao sincronizar conquista:', e)
      }
    }

    window.dispatchEvent(new Event('balance_updated'))
    window.dispatchEvent(new Event('consumables_updated'))
    window.dispatchEvent(new Event('inventory_updated'))
    showToast(`🎁 Recompensa Reclamada! +${ach.reward.coins.toLocaleString('pt-PT')} € Acorda adicionados!`)
  }

  // Abrir Modal de Edição de Perfil
  const openEditModal = () => {
    setEditName(displayName)
    setEditDistrict(district)
    setEditAvatar(avatar)
    setEditAvatarId(equippedAvatarId)
    setIsEditModalOpen(true)
  }

  // Guardar Edição de Perfil
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSavingEdit(true)

    try {
      const newName = editName.trim() || displayName
      const permanentDistrict = district || 'Portugal'
      const rawAvatar = editAvatar || avatar
      let newAvatar = getAvatarImage(rawAvatar)
      let newAvatarId = normalizeAvatarId(editAvatarId || equippedAvatarId || rawAvatar)

      const isFree = newAvatarId === STARTER_AVATAR_ID || newAvatarId === DEFAULT_AVATAR_ID
      const isOwned = isFree || inventory.avatars.includes(newAvatarId) || unlockedItems.includes(newAvatarId) || (Boolean(auth.currentUser?.uid) && rawAvatar === avatar && isPersonalAvatarUrl(rawAvatar, auth.currentUser?.uid))
      if (!isOwned) {
        newAvatarId = equippedAvatarId || STARTER_AVATAR_ID
        newAvatar = getAvatarImage(newAvatarId)
      }

      setDisplayName(newName)
      setDistrict(permanentDistrict)
      setAvatar(newAvatar)
      setEquippedAvatarId(newAvatarId)

      localStorage.setItem('user_display_name', newName)
      localStorage.setItem('user_district', permanentDistrict)
      localStorage.setItem('user_equipped_avatar', newAvatar)
      localStorage.setItem('user_equipped_avatar_id', newAvatarId)
      localStorage.setItem('equipped_avatar_id', newAvatarId)

      if (auth.currentUser) {
        await updateProfile(auth.currentUser, {
          displayName: newName,
          photoURL: newAvatar,
        })

        await updateDoc(doc(db, 'users', auth.currentUser.uid), {
          displayName: newName,
          name: newName,
          district: permanentDistrict,
          districtLocked: true,
          avatar: newAvatar,
          photoURL: newAvatar,
          avatarId: newAvatarId,
          equippedAvatar: newAvatarId,
          'equipped.avatar': newAvatar,
          'equipped.avatarId': newAvatarId,
        })

        await setDoc(doc(db, 'publicProfiles', auth.currentUser.uid), {
          displayName: newName,
          name: newName,
          district: permanentDistrict,
          avatar: newAvatar,
          photoURL: newAvatar,
          avatarId: newAvatarId,
          equippedAvatar: newAvatarId,
          'equipped.avatar': newAvatar,
        }, { merge: true })
      }

      window.dispatchEvent(new Event('avatarChanged'))
      window.dispatchEvent(new Event('inventory_updated'))
      window.dispatchEvent(new Event('storage'))
      showToast('Perfil atualizado com sucesso!')
      setIsEditModalOpen(false)
    } catch (err) {
      console.error(err)
      showToast('Erro ao atualizar o perfil.')
    } finally {
      setIsSavingEdit(false)
    }
  }

  // Logout de Sessão Definitivo
  const handleLogout = async () => {
    setIsLoggingOut(true)
    try {
      showToast('A terminar sessão...')
      await performLogout('/')
    } catch (err) {
      console.error('[LOGOUT ERROR]', err)
      window.location.href = '/'
    } finally {
      setIsLoggingOut(false)
    }
  }

  // Reautenticação com Google para eliminação
  const handleReauthGoogle = async () => {
    if (!auth.currentUser) return
    setIsDeleting(true)
    setDeleteError(null)
    try {
      const { GoogleAuthProvider, reauthenticateWithPopup } = await import('firebase/auth')
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      await reauthenticateWithPopup(auth.currentUser, provider)
      setNeedsReauth(false)
      await handleDeleteAccount()
    } catch (e: any) {
      setDeleteError('Falha na reautenticação com a Google: ' + (e?.message || 'Tenta novamente.'))
      setIsDeleting(false)
    }
  }

  // Eliminar Conta Definitivamente com Limpeza Centralizada no Servidor, Presença e Caches
  const handleDeleteAccount = async () => {
    if (deleteConfirmationText.trim().toUpperCase() !== 'ELIMINAR') {
      setDeleteError('Por favor escreve "ELIMINAR" para confirmar a remoção permanente.')
      return
    }

    const currentUser = auth.currentUser
    if (!currentUser) {
      setDeleteError('Sessão expirada. Inicia sessão novamente.')
      return
    }

    // Proteção de Segurança para a Conta Oficial
    if (
      currentUser.email === 'ricardo19correia@gmail.com' ||
      currentUser.uid === 'A4tBQnNi8ySw2lYUI7rlxAo2bKE2'
    ) {
      setDeleteError('Esta conta oficial de Administrador/Fundador está protegida contra eliminação.')
      return
    }

    setIsDeleting(true)
    setDeleteError(null)

    try {
      const uid = currentUser.uid

      // 1. Sinalizar localmente de imediato que a conta está em processo de eliminação
      // Isso impede qualquer listener onSnapshot de tentar ressuscitar dados ou criar perfis default
      if (typeof window !== 'undefined') {
        localStorage.setItem('account_deleted', 'true')
        sessionStorage.setItem('account_deleted', 'true')
        localStorage.setItem(`account_deleted_${uid}`, 'true')
      }

      // 2. Parar de imediato a presença online e apagar o documento publicPresence
      try {
        const { stopPresenceCompletely } = await import('@/lib/real-presence')
        await stopPresenceCompletely(uid)
      } catch (presErr) {
        console.warn('[DELETE] Aviso ao parar presença local:', presErr)
      }

      // 3. Se for exigida reautenticação prévia por palavra-passe
      if (needsReauth && deletePassword && currentUser.email) {
        try {
          const credential = EmailAuthProvider.credential(currentUser.email, deletePassword)
          await reauthenticateWithCredential(currentUser, credential)
        } catch (credErr: any) {
          setIsDeleting(false)
          setDeleteError('A palavra-passe introduzida está incorreta.')
          return
        }
      }

      // 4. Obter token de autenticação atualizado para a API segura
      let idToken = ''
      try {
        idToken = await currentUser.getIdToken(true)
      } catch (tokenErr: any) {
        if (tokenErr?.code === 'auth/user-token-expired' || tokenErr?.code === 'auth/requires-recent-login') {
          const isGoogle = currentUser.providerData.some((p) => p.providerId === 'google.com')
          if (isGoogle) {
            const { GoogleAuthProvider, reauthenticateWithPopup } = await import('firebase/auth')
            const provider = new GoogleAuthProvider()
            provider.setCustomParameters({ prompt: 'select_account' })
            await reauthenticateWithPopup(currentUser, provider)
            idToken = await currentUser.getIdToken(true)
          } else {
            setNeedsReauth(true)
            setIsDeleting(false)
            setDeleteError('Por favor introduz a tua palavra-passe abaixo para confirmar a eliminação.')
            return
          }
        } else {
          throw tokenErr
        }
      }

      // 5. Invocação do Serviço Central de Eliminação Atómica no Backend (Admin SDK)
      // Executa a purga total de Auth, Firestore (todas as coleções), Storage, Presença, Duelos e Referências
      const deleteResponse = await fetch('/api/account/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ idToken }),
      })

      const deleteResult = await deleteResponse.json().catch(() => ({}))
      if (!deleteResponse.ok || !deleteResult.success) {
        throw new Error(deleteResult.error || 'Falha ao processar a eliminação definitiva no servidor.')
      }

      // 6. Terminar sessão no cliente Firebase Auth
      try {
        const { signOut } = await import('firebase/auth')
        await signOut(auth)
      } catch {}

      // 7. Limpeza Total e Irreversível de Memória, Caches, LocalStorage e IndexedDB
      if (typeof window !== 'undefined') {
        localStorage.clear()
        sessionStorage.clear()
        localStorage.setItem('account_deleted', 'true')
        try {
          window.indexedDB.deleteDatabase('firebaseLocalStorageDb')
          window.indexedDB.deleteDatabase('firebase-heartbeat-database')
          window.indexedDB.deleteDatabase('firestore/[DEFAULT]/desafio-nacional-5fe71/main')
        } catch (e) {}
      }

      // 8. Redirecionar imediatamente para a página de confirmação
      setIsDeleting(false)
      setIsDeleteModalOpen(false)
      window.location.replace('/conta-eliminada')
    } catch (err: any) {
      console.error('[DELETE ACCOUNT ERROR]', err)
      setIsDeleting(false)
      const code = err?.code || ''
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setDeleteError('A palavra-passe introduzida está incorreta.')
      } else if (code === 'auth/network-request-failed') {
        setDeleteError('Falha de ligação à rede. Verifica a tua conexão com a Internet.')
      } else if (code === 'auth/popup-closed-by-user') {
        setDeleteError('A janela de autenticação Google foi fechada antes de concluir.')
      } else {
        setDeleteError(err?.message || 'Ocorreu um erro ao eliminar a conta. Tenta novamente mais tarde.')
      }
    }
  }

  // Lista de Avatares Desbloqueados para o Seletor do Modal (Exclusivamente os 5 avatares reais)
  const availableUnlockedAvatars = useMemo(() => {
    return REAL_AVATARS
  }, [])

  // Cosméticos Desbloqueados no Inventário
  const unlockedCosmetics = useMemo(() => {
    return MASTER_PROFILE_CATALOG.filter((item) => {
      let isUnlocked = false

      if (item.category === 'avatars') {
        const isFree = item.id === DEFAULT_AVATAR_ID
        isUnlocked = isFree || inventory.avatars.includes(item.id) || unlockedItems.includes(item.id)
      } else if (item.category === 'molduras') {
        const ownedDirectly =
          item.id === 'default' ||
          inventory.frames.includes(item.id) ||
          unlockedItems.includes(item.id) ||
          Boolean((profile as any)?.unlockedFrames?.includes(item.id))

        const ownedViaAlias =
          inventory.frames.some((fId) => FRAME_ALIASES[fId] === item.id) ||
          unlockedItems.some((fId) => FRAME_ALIASES[fId] === item.id) ||
          Boolean((profile as any)?.unlockedFrames?.some((fId: string) => FRAME_ALIASES[fId] === item.id))

        isUnlocked = ownedDirectly || ownedViaAlias
      } else if (item.category === 'arenas') {
        const isDefault = item.id === 'arena_1'
        isUnlocked = isDefault || inventory.arenas.includes(item.id) || unlockedItems.includes(item.id)
      } else if (item.category === 'titulos') {
        isUnlocked = isTitleOwned(inventory.titles, item.id) || unlockedItems.includes(item.id) || unlockedItems.includes(item.name)
      }

      if (!isUnlocked) return false
      if (inventoryFilter === 'todos') return true
      return item.category === inventoryFilter
    })
  }, [inventory, unlockedItems, inventoryFilter, profile])

  // Estatísticas de Conquistas Calculadas Dinamicamente
  const userAchievements = useMemo(() => {
    return ACHIEVEMENTS_LIST.map((ach) => {
      let progress = 0
      switch (ach.statKey) {
        case 'gamesPlayed':
          progress = profile?.gamesPlayed ?? 0
          break
        case 'questionsAnswered':
          progress = profile?.questionsAnswered ?? (profile?.totalQuestions ?? 0)
          break
        case 'level':
          progress = userLevel
          break
        case 'duelsWon':
          progress = (profile as any)?.stats?.duelsWon ?? (profile?.wins ?? 0)
          break
        case 'bestStreak':
          progress = profile?.bestStreak ?? 0
          break
        case 'historiaCorrect':
          progress = getCanonicalCategoryData((profile as any)?.categoryStats, 'historia', ['historia-portugal', 'historia_de_portugal', 'história']).correctAnswers
          break
        case 'geografiaCorrect':
          progress = getCanonicalCategoryData((profile as any)?.categoryStats, 'geografia', ['geografia-territorio', 'distrito', 'o-meu-distrito']).correctAnswers
          break
        case 'desportoCorrect':
          progress = getCanonicalCategoryData((profile as any)?.categoryStats, 'desporto', ['desporto-nacional', 'futebol', 'futebol-portugues']).correctAnswers
          break
        case 'culturaCorrect':
          progress = getCanonicalCategoryData((profile as any)?.categoryStats, 'cultura', ['cultura-tradicoes', 'musica', 'cinema-tv']).correctAnswers
          break
        case 'simbolosCorrect':
          progress = getCanonicalCategoryData((profile as any)?.categoryStats, 'simbolos', ['gastronomia', 'simbolos-gastronomia', 'gastronomia-portuguesa']).correctAnswers
          break
        case 'districtGames':
          progress = getCanonicalCategoryData((profile as any)?.categoryStats, 'geografia', ['distrito', 'o-meu-distrito', 'desafio-cidade']).gamesPlayed
          break
        case 'districtsFaced':
          progress = (profile as any)?.stats?.districtsFaced ?? 0
          break
        case 'coins':
          progress = userCoins
          break
        case 'malucoGames':
          progress = getCanonicalCategoryData((profile as any)?.categoryStats, 'maluco', ['modo-maluco', 'modo_maluco']).gamesPlayed
          break
        case 'malucoCorrect':
          progress = getCanonicalCategoryData((profile as any)?.categoryStats, 'maluco', ['modo-maluco', 'modo_maluco']).correctAnswers
          break
        case 'isFounder':
          progress = (profile as any)?.isFounder ? 1 : 0
          break
        case 'isTop10':
          progress = nationalRank ? (nationalRank <= 10 ? 1 : 0) : 0
          break
        case 'isTop1':
          progress = nationalRank === 1 ? 1 : 0
          break
        default:
          progress = 0
      }

      const isCompleted = progress >= ach.maxProgress
      const isClaimed = Boolean(claimedAchievements[ach.id])
      const canClaim = isCompleted && !isClaimed

      return {
        ...ach,
        currentProgress: Math.min(progress, ach.maxProgress),
        isCompleted,
        isClaimed,
        canClaim,
      }
    })
  }, [profile, userLevel, userCoins, claimedAchievements, nationalRank])

  // Métricas Globais de Conquistas
  const totalAchievementsCount = userAchievements.length
  const completedAchievementsCount = userAchievements.filter((a) => a.isCompleted).length
  const claimableCount = userAchievements.filter((a) => a.canClaim).length
  const globalProgressPercentage = Math.round((completedAchievementsCount / totalAchievementsCount) * 100)

  // Conquistas Filtradas
  const filteredAchievements = useMemo(() => {
    if (achievementCategory === 'todas') return userAchievements
    return userAchievements.filter((a) => a.category === achievementCategory)
  }, [userAchievements, achievementCategory])

  // Estatísticas Canónicas do Utilizador (Fonte Única da Verdade — 100% Determinístico e Real)
  const gameStats = useMemo(() => getUserGameStats(profile), [profile])
  const categoryStats = useMemo(() => getUserCategoryStats(profile), [profile])

  const DIVISION_THRESHOLDS: Record<CompetitiveDivision, { name: string; tier: string; minRating: number; maxRating: number }> = {
    Bronze: { name: 'Bronze', tier: 'I', minRating: 0, maxRating: 1000 },
    Prata: { name: 'Prata', tier: 'I', minRating: 1000, maxRating: 1300 },
    Ouro: { name: 'Ouro', tier: 'I', minRating: 1300, maxRating: 1600 },
    Platina: { name: 'Platina', tier: 'I', minRating: 1600, maxRating: 1900 },
    Diamante: { name: 'Diamante', tier: 'I', minRating: 1900, maxRating: 2200 },
    Mestre: { name: 'Mestre', tier: 'I', minRating: 2200, maxRating: 2500 },
    'Lendário': { name: 'Lendário', tier: 'Elite', minRating: 2500, maxRating: Infinity },
  }

  const currentLp = (profile as any)?.rating ?? (profile as any)?.elo ?? Math.max(500, Math.round(1000 + (gameStats.wins1v1 * 25) - (gameStats.losses1v1 * 15) + (profile?.xp ? profile.xp / 100 : 0)))
  const divisionKey = calculateCompetitiveDivision(currentLp)
  const division = DIVISION_THRESHOLDS[divisionKey] || DIVISION_THRESHOLDS.Bronze
  const divisionColor = DIVISION_COLORS[divisionKey]?.text || 'text-amber-400'
  const dailyVault = (profile as any)?.dailyVault || {}
  const streak = typeof dailyVault.currentStreak === 'number' ? dailyVault.currentStreak : (profile?.streak ?? (profile as any)?.currentStreak ?? (profile as any)?.streakCount ?? 0)
  const bestStreak = typeof dailyVault.bestStreak === 'number' ? dailyVault.bestStreak : (profile?.bestStreak ?? (profile as any)?.maxStreak ?? streak)
  const vaultTotalOpened = typeof dailyVault.totalOpened === 'number' ? dailyVault.totalOpened : 0
  const vaultTotalAcordas = typeof dailyVault.totalAcordasWon === 'number' ? dailyVault.totalAcordasWon : 0
  const vaultTotalAids = typeof dailyVault.totalAidsWon === 'number' ? dailyVault.totalAidsWon : 0
  const vaultLastReward = dailyVault.lastReward ? (dailyVault.lastReward.label || dailyVault.lastReward.shortLabel || 'Nenhuma') : 'Nenhuma'
  const xpCurrent = progressInfo.xpIntoLevel
  const xpTotalNext = progressInfo.xpNeededForLevel || 1000
  const xpProgressPct = Math.min(100, Math.round(progressInfo.progressPercentage))
  const wins = gameStats.wins1v1
  const losses = gameStats.losses1v1
  const totalGames = gameStats.gamesPlayed
  const winRate = gameStats.winRate
  const totalAnswered = gameStats.totalAnswered
  const totalCorrect = gameStats.totalCorrect
  const accuracyRate = gameStats.accuracy
  const avgResponseTime = gameStats.avgResponseTime

  if (!mounted || !authResolved || (profileLoading && !profile) || !user) {
    return (
      <div className="relative min-h-screen w-full bg-transparent text-white p-4 md:p-8 flex flex-col items-center justify-center overflow-x-hidden">
        <AppBackground />
        <div className="absolute top-4 left-4 z-20">
          <GlobalBackButton showAlways={true} fallbackUrl="/" variant="standalone" />
        </div>
        <div className="relative z-10 flex flex-col items-center gap-4 bg-slate-900/80 border border-slate-800 p-8 rounded-3xl backdrop-blur-xl shadow-2xl">
          <div className="h-12 w-12 rounded-full border-4 border-emerald-500/20 border-t-emerald-400 animate-spin" />
          <p className="text-sm font-bold text-slate-300 animate-pulse">A carregar o perfil oficial...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="relative min-h-screen w-full bg-transparent text-white p-4 md:p-8 flex flex-col items-center overflow-x-hidden">
      {/* 1. FUNDO OFICIAL: PERFIL */}
      <AppBackground />

      {/* Top Navigation */}
      <div className="w-full max-w-5xl flex items-center justify-between mb-6">
        <GlobalBackButton showAlways={true} fallbackUrl="/" variant="standalone" />

        {toastMessage && (
          <div className="px-4 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 text-slate-950 shadow-xl border border-emerald-400 animate-fade-in">
            {toastMessage}
          </div>
        )}

        <div className="flex items-center gap-3">
          <div className="px-3.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 font-mono text-xs font-black flex items-center gap-1.5 shadow-inner">
            <span>🪙</span>
            <span>{userCoins.toLocaleString('pt-PT')} €</span>
          </div>

          <Link 
            href="/loja"
            className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/40 text-sm font-bold transition-all shadow-[0_0_15px_rgba(16,185,129,0.2)]"
          >
            Ir para a Loja
          </Link>
        </div>
      </div>

      {/* Profile Header Card */}
      <div className="w-full max-w-5xl bg-slate-900/80 border border-slate-800 backdrop-blur-xl rounded-3xl p-6 md:p-8 shadow-2xl mb-8 relative overflow-hidden">
        {/* Subtle decorative background glow */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row items-center justify-between gap-6 relative z-10">
          <div className="flex flex-col md:flex-row items-center gap-6 text-center md:text-left">
            <div className="relative">
              <UserAvatar avatarUrl={avatar} name={displayName} activeFrame={equippedFrame} size="xl" isCurrentUser={true} />
              <span className="absolute -bottom-2 -right-2 bg-amber-500 text-slate-950 text-xs font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-lg z-20">
                NÍVEL {userLevel}
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex flex-col md:flex-row md:items-center gap-2.5">
                <h1 className="text-2xl md:text-3xl font-black tracking-wide text-white">
                  {displayName}
                </h1>
                <span className="inline-flex items-center justify-center gap-1 text-xs font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-500/40 px-3 py-1 rounded-full w-fit mx-auto md:mx-0 shadow-sm">
                  <MapPin className="w-3.5 h-3.5 text-emerald-400" /> {district}
                </span>
                {title && (
                  <span className="inline-block px-2.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-xs font-bold text-amber-300 tracking-wide">
                    « {title.replace(/^Título:\s*«?/, '').replace(/»?$/, '')} »
                  </span>
                )}
              </div>

              <div className="flex items-center justify-center md:justify-start gap-2 text-xs text-slate-400">
                <span className="text-emerald-400 font-bold">Membro Fundador</span>
                <span>•</span>
                <span>ID: {user?.uid ? user.uid.slice(0, 8).toUpperCase() : '-'}</span>
              </div>

              {/* Barra de Progresso de Nível */}
              <div className="w-full bg-slate-800/90 rounded-full h-3 max-w-md mt-2 border border-slate-700/50 overflow-hidden shadow-inner">
                <div 
                  className="bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 h-full rounded-full transition-all duration-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]" 
                  style={{ width: `${progressInfo.progressPercentage}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-400 font-medium">
                {progressInfo.isMaxLevel
                  ? 'Nível Máximo Atingido!'
                  : `${progressInfo.xpIntoLevel.toLocaleString('pt-PT')} / ${progressInfo.xpNeededForLevel.toLocaleString('pt-PT')} XP para Nível ${progressInfo.currentLevel.level + 1}`}
              </p>
            </div>
          </div>

          {/* Botões de Ação Rápida no Perfil */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/definicoes"
              className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-600 transition-all shadow-md active:scale-95"
            >
              <Settings className="w-4 h-4 text-cyan-400" />
              <span>Definições</span>
            </Link>

            <button
              onClick={openEditModal}
              className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-600 transition-all shadow-md active:scale-95"
            >
              <Edit3 className="w-4 h-4 text-emerald-400" />
              <span>Editar Perfil</span>
            </button>

            <button
              onClick={() => setIsLogoutModalOpen(true)}
              className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800/80 hover:bg-rose-950/60 hover:text-rose-300 text-slate-300 font-bold text-xs border border-slate-700 hover:border-rose-500/40 transition-all shadow-md active:scale-95"
            >
              <LogOut className="w-4 h-4 text-rose-400" />
              <span>Sair</span>
            </button>
          </div>
        </div>

        {/* Stats Grid Rápido */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8 pt-6 border-t border-slate-800/80">
          <div className="bg-slate-950/60 border border-slate-800/80 rounded-2xl p-4 flex flex-col items-center justify-center text-center">
            <Trophy className="w-5 h-5 text-amber-400 mb-1" />
            <span className="text-xl font-black text-white">{userXp.toLocaleString('pt-PT')}</span>
            <span className="text-xs text-slate-400">XP Total</span>
          </div>
          <div className="bg-slate-950/60 border border-slate-800/80 rounded-2xl p-4 flex flex-col items-center justify-center text-center">
            <Award className="w-5 h-5 text-emerald-400 mb-1" />
            <span className="text-xl font-black text-emerald-400">
              {nationalRank ? `#${nationalRank}` : '-'}
            </span>
            <span className="text-xs text-slate-400">Posição Nacional</span>
          </div>
          <div className="bg-slate-950/60 border border-slate-800/80 rounded-2xl p-4 flex flex-col items-center justify-center text-center">
            <Zap className="w-5 h-5 text-cyan-400 mb-1" />
            <span className="text-xl font-black text-white">
              {accuracyRate}%
            </span>
            <span className="text-xs text-slate-400">Taxa de Acerto</span>
          </div>
          <div className="bg-slate-950/60 border border-slate-800/80 rounded-2xl p-4 flex flex-col items-center justify-center text-center">
            <Flame className="w-5 h-5 text-orange-400 mb-1" />
            <span className="text-xl font-black text-orange-400">
              {wins}
            </span>
            <span className="text-xs text-slate-400">Vitórias em Duelo</span>
          </div>
        </div>
      </div>

      {/* Navegação de Abas Principais (6 Secções Oficiais) */}
      <div className="w-full max-w-5xl flex gap-2 mb-6 border-b border-slate-800 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('progressao')}
          className={`cursor-pointer flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
            activeTab === 'progressao'
              ? 'bg-emerald-500 text-slate-950 shadow-[0_0_15px_rgba(16,185,129,0.4)]'
              : 'bg-slate-900/60 text-slate-400 hover:text-white border border-slate-800'
          }`}
        >
          <TrendingUp className="w-4 h-4" /> 📈 Progressão
        </button>

        <button
          onClick={() => setActiveTab('rankings')}
          className={`cursor-pointer flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
            activeTab === 'rankings'
              ? 'bg-emerald-500 text-slate-950 shadow-[0_0_15px_rgba(16,185,129,0.4)]'
              : 'bg-slate-900/60 text-slate-400 hover:text-white border border-slate-800'
          }`}
        >
          <Trophy className="w-4 h-4" /> 🏆 Rankings
        </button>

        <button
          onClick={() => setActiveTab('estatisticas')}
          className={`cursor-pointer flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
            activeTab === 'estatisticas'
              ? 'bg-emerald-500 text-slate-950 shadow-[0_0_15px_rgba(16,185,129,0.4)]'
              : 'bg-slate-900/60 text-slate-400 hover:text-white border border-slate-800'
          }`}
        >
          <BarChart3 className="w-4 h-4" /> 📊 Estatísticas
        </button>

        <button
          onClick={() => setActiveTab('conquistas')}
          className={`cursor-pointer flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap relative ${
            activeTab === 'conquistas'
              ? 'bg-emerald-500 text-slate-950 shadow-[0_0_15px_rgba(16,185,129,0.4)]'
              : 'bg-slate-900/60 text-slate-400 hover:text-white border border-slate-800'
          }`}
        >
          <Sparkles className="w-4 h-4" /> 🎖️ Conquistas
          {claimableCount > 0 && (
            <span className="ml-1 px-2 py-0.2 rounded-full text-[10px] font-black bg-amber-400 text-slate-950 animate-bounce">
              {claimableCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('colecao')}
          className={`cursor-pointer flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
            activeTab === 'colecao'
              ? 'bg-emerald-500 text-slate-950 shadow-[0_0_15px_rgba(16,185,129,0.4)]'
              : 'bg-slate-900/60 text-slate-400 hover:text-white border border-slate-800'
          }`}
        >
          <ShoppingBag className="w-4 h-4" /> 🎒 Coleção
        </button>

        <button
          onClick={() => setActiveTab('historico')}
          className={`cursor-pointer flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap ${
            activeTab === 'historico'
              ? 'bg-emerald-500 text-slate-950 shadow-[0_0_15px_rgba(16,185,129,0.4)]'
              : 'bg-slate-900/60 text-slate-400 hover:text-white border border-slate-800'
          }`}
        >
          <Swords className="w-4 h-4" /> ⚔️ Histórico
        </button>
      </div>

      {/* Conteúdo das Abas */}
      <div className="w-full max-w-5xl">
        {/* ========================================================= */}
        {/* SECÇÃO 1: PROGRESSÃO */}
        {/* ========================================================= */}
        {activeTab === 'progressao' && (
          <div className="space-y-6 animate-fade-in">
            {/* Card Principal: Nível & Barra de XP */}
            <div className="p-6 md:p-8 rounded-3xl bg-slate-900/90 border border-emerald-500/30 shadow-2xl relative overflow-hidden backdrop-blur-xl">
              <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6 relative z-10">
                <div>
                  <span className="text-xs font-black uppercase tracking-wider text-emerald-400">Progresso Nacional</span>
                  <h2 className="text-2xl md:text-3xl font-black text-white flex items-center gap-2">
                    Nível {userLevel}
                    <span className="text-sm font-normal text-slate-400">({userXp.toLocaleString('pt-PT')} XP acumulado)</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Cada resposta correta e duelo vencido aproxima-te do próximo patamar de glória.
                  </p>
                </div>
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl px-5 py-3 text-right">
                  <p className="text-[11px] uppercase font-bold text-slate-400">Próximo Nível</p>
                  <p className="text-lg font-mono font-black text-emerald-400">
                    {progressInfo.isMaxLevel ? (
                      'Nível Máximo'
                    ) : (
                      <>
                        {progressInfo.xpRemaining.toLocaleString('pt-PT')} XP <span className="text-xs text-slate-400 font-normal">restantes</span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              {/* Barra de XP */}
              <div className="relative z-10 space-y-2">
                <div className="flex items-center justify-between text-xs font-mono font-bold text-slate-300">
                  <span>{progressInfo.xpIntoLevel.toLocaleString('pt-PT')} XP</span>
                  <span>{Math.round(progressInfo.progressPercentage)}%</span>
                  <span>{progressInfo.isMaxLevel ? 'Nível Máximo' : `${progressInfo.xpNeededForLevel.toLocaleString('pt-PT')} XP`}</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-4 border border-slate-800 p-0.5 overflow-hidden shadow-inner">
                  <div
                    className="bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 h-full rounded-full transition-all duration-700 shadow-[0_0_15px_rgba(16,185,129,0.5)]"
                    style={{ width: `${progressInfo.progressPercentage}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Grid de Streak & Saldo de Acordas */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Dias Seguidos (Streak) & Cofre Diário */}
              <VaultSessionOnly>
              <div className="p-6 rounded-3xl bg-slate-900/80 border border-orange-500/30 shadow-xl relative overflow-hidden backdrop-blur-md flex flex-col justify-between">
                <div className="absolute top-0 right-0 w-40 h-40 bg-orange-500/10 rounded-full blur-2xl pointer-events-none" />
                <div>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-orange-500/20 text-orange-400 border border-orange-500/30 flex items-center justify-center text-2xl shadow-inner">
                        🔥
                      </div>
                      <div>
                        <h3 className="font-black text-white text-lg">Cofre Diário &amp; Streaks</h3>
                        <p className="text-xs text-slate-400">Progresso e recompensas conquistadas a cada 24 horas.</p>
                      </div>
                    </div>

                    <Link
                      href="/cofre"
                      className="px-3 py-1.5 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-orange-300 text-xs font-bold transition flex items-center gap-1 shrink-0"
                    >
                      <span>Abrir</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  {/* Grelha de Métricas Reais do Cofre */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-3 border-t border-slate-800">
                    <div className="bg-slate-950/60 rounded-2xl p-2.5 border border-slate-800">
                      <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">Streak Atual</span>
                      <span className="text-xl font-black text-orange-400 font-mono">{streak} {streak === 1 ? 'dia' : 'dias'}</span>
                    </div>

                    <div className="bg-slate-950/60 rounded-2xl p-2.5 border border-slate-800">
                      <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">Melhor Streak</span>
                      <span className="text-xl font-black text-amber-300 font-mono">{bestStreak} {bestStreak === 1 ? 'dia' : 'dias'}</span>
                    </div>

                    <div className="bg-slate-950/60 rounded-2xl p-2.5 border border-slate-800">
                      <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">Cofres Abertos</span>
                      <span className="text-xl font-black text-emerald-400 font-mono">{vaultTotalOpened}</span>
                    </div>

                    <div className="bg-slate-950/60 rounded-2xl p-2.5 border border-slate-800">
                      <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">Acordas Recebidas</span>
                      <span className="text-base font-black text-amber-300 font-mono">+{vaultTotalAcordas} 🪙</span>
                    </div>

                    <div className="bg-slate-950/60 rounded-2xl p-2.5 border border-slate-800">
                      <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">Ajudas Ganhas</span>
                      <span className="text-base font-black text-cyan-300 font-mono">{vaultTotalAids} un.</span>
                    </div>

                    <div className="bg-slate-950/60 rounded-2xl p-2.5 border border-slate-800">
                      <span className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">Última Recompensa</span>
                      <span className="text-xs font-bold text-white truncate block mt-0.5" title={vaultLastReward}>
                        {vaultLastReward}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              </VaultSessionOnly>

              {/* Saldo de Acordas */}
              <div className="p-6 rounded-3xl bg-slate-900/80 border border-amber-500/30 shadow-xl relative overflow-hidden backdrop-blur-md flex flex-col justify-between">
                <div className="absolute top-0 right-0 w-40 h-40 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />
                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center text-2xl shadow-inner">
                      🪙
                    </div>
                    <div>
                      <h3 className="font-black text-white text-lg">Saldo de Acordas</h3>
                      <p className="text-xs text-slate-400">A moeda de prestígio para cosméticos, ajudas e personalização.</p>
                    </div>
                  </div>
                  <div className="bg-slate-950/60 rounded-2xl p-4 border border-slate-800 mb-4 flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-400">Saldo Disponível:</span>
                    <span className="text-2xl font-mono font-black text-amber-300">
                      {userCoins.toLocaleString('pt-PT')} <span className="text-sm">🪙</span>
                    </span>
                  </div>
                </div>
                <Link
                  href="/loja"
                  className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-amber-500/20 active:scale-98"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Visitar Loja Oficial</span>
                </Link>
              </div>
            </div>

            {/* Marcos de Nível */}
            <div className="p-6 rounded-3xl bg-slate-900/60 border border-slate-800 shadow-xl">
              <h3 className="font-black text-white text-base flex items-center gap-2 mb-4">
                <Target className="w-5 h-5 text-cyan-400" /> Metas de Escalão &amp; Recompensas
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { lvl: 5, reward: 'Título: Cidadão Ativo', desc: 'Desbloqueado no nível 5' },
                  { lvl: 10, reward: 'Moldura Quinas Douradas', desc: 'Desbloqueado no nível 10' },
                  { lvl: 25, reward: 'Arena do Tejo', desc: 'Desbloqueado no nível 25' },
                  { lvl: 50, reward: 'Título: Grão-Mestre', desc: 'Desbloqueado no nível 50' },
                ].map((m) => {
                  const reached = userLevel >= m.lvl
                  return (
                    <div
                      key={m.lvl}
                      className={cn(
                        'p-4 rounded-2xl border transition-all',
                        reached
                          ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300'
                          : 'bg-slate-950/40 border-slate-800/80 text-slate-400 opacity-80'
                      )}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className={cn('text-xs font-black px-2 py-0.5 rounded-md font-mono', reached ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400')}>
                          NÍVEL {m.lvl}
                        </span>
                        {reached ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Lock className="w-4 h-4 text-slate-600" />}
                      </div>
                      <p className="text-sm font-bold text-white">{m.reward}</p>
                      <p className="text-[11px] text-slate-400 mt-1">{reached ? 'Desbloqueado!' : m.desc}</p>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* SECÇÃO 2: RANKINGS */}
        {/* ========================================================= */}
        {activeTab === 'rankings' && (
          <div className="space-y-6 animate-fade-in">
            {/* Divisão Competitiva Hero */}
            <div className="p-6 md:p-8 rounded-3xl bg-slate-900/90 border border-purple-500/30 shadow-2xl relative overflow-hidden backdrop-blur-xl">
              <div className="absolute top-0 right-0 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4 relative z-10">
                <div>
                  <span className="text-xs font-black uppercase tracking-wider text-purple-400">Classificação Competitiva</span>
                  <h2 className="text-2xl md:text-3xl font-black text-white flex items-center gap-3">
                    <span className={divisionColor}>{division.name} {division.tier}</span>
                    <span className="text-sm font-mono font-bold text-slate-400">({currentLp} LP)</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Vence partidas na Arena de Duelos 1v1 para subir de divisão e qualificar-te para os rankings de topo.
                  </p>
                </div>
                <Link
                  href="/rankings"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-lg shadow-purple-600/30 active:scale-95 shrink-0"
                >
                  <Trophy className="w-4 h-4" />
                  <span>Ver Tabela Completa</span>
                </Link>
              </div>

              {/* LP Bar */}
              <div className="relative z-10 pt-2">
                <div className="flex items-center justify-between text-xs font-mono font-bold text-slate-400 mb-1.5">
                  <span>{division.minRating} LP</span>
                  <span className="text-purple-300">{currentLp} LP Atual</span>
                  <span>{division.maxRating === Infinity ? 'MAX' : `${division.maxRating} LP`}</span>
                </div>
                <div className="w-full bg-slate-950 rounded-full h-3 border border-slate-800 p-0.5 overflow-hidden shadow-inner">
                  <div
                    className="bg-gradient-to-r from-purple-600 via-pink-500 to-amber-400 h-full rounded-full transition-all duration-700 shadow-[0_0_10px_rgba(168,85,247,0.5)]"
                    style={{
                      width: `${Math.min(100, Math.max(5, division.maxRating === Infinity ? 100 : Math.round(((currentLp - division.minRating) / (division.maxRating - division.minRating)) * 100)))}%`
                    }}
                  />
                </div>
              </div>
            </div>

            {/* 4 Posições Geográficas & Território */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* 1. Ranking Nacional */}
              <div className="p-5 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-slate-400 uppercase">Nacional</span>
                    <Award className="w-5 h-5 text-emerald-400" />
                  </div>
                  <p className="text-3xl font-mono font-black text-emerald-400">
                    {nationalRank ? `#${nationalRank}` : '-'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">Entre todos os jogadores de Portugal</p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-800/80 text-[11px] text-slate-500">
                  Atualizado em tempo real
                </div>
              </div>

              {/* 2. Ranking Distrital */}
              <div className="p-5 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-slate-400 uppercase">Distrital</span>
                    <MapPin className="w-5 h-5 text-cyan-400" />
                  </div>
                  <p className="text-3xl font-mono font-black text-cyan-400">
                    {districtRank ? `#${districtRank}` : '-'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">No distrito de <strong>{district}</strong></p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-800/80 text-[11px] text-slate-500">
                  Pontuação distrital ativa
                </div>
              </div>

              {/* 3. Ranking Municipal */}
              <div className="p-5 rounded-3xl bg-slate-900/80 border border-slate-800 shadow-xl flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-slate-400 uppercase">Municipal</span>
                    <Building2 className="w-5 h-5 text-amber-400" />
                  </div>
                  <p className="text-3xl font-mono font-black text-amber-400">
                    {cityRank ? `#${cityRank}` : '-'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">No concelho de <strong>{city || 'Geral'}</strong></p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-800/80 text-[11px] text-slate-500">
                  Ranking Municipal // Meu Distrito
                </div>
              </div>

              {/* 4. Rei do Distrito */}
              <div className="p-5 rounded-3xl bg-slate-900/80 border border-amber-500/30 shadow-xl flex flex-col justify-between bg-gradient-to-b from-amber-950/20 to-slate-900/80">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-amber-400 uppercase">Soberania Distrital</span>
                    <Crown className="w-5 h-5 text-amber-400" />
                  </div>
                  <p className="text-lg font-black text-white truncate">
                    {districtKing || 'Sem Rei Definido'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {districtKing && districtKing === displayName
                      ? '👑 És o Soberano atual deste território!'
                      : 'Disputa a liderança no Meu Distrito'}
                  </p>
                </div>
                <Link
                  href="/meu-distrito"
                  className="mt-4 pt-3 border-t border-slate-800/80 text-[11px] font-bold text-amber-400 hover:text-amber-300 transition-colors flex items-center justify-between"
                >
                  <span>Batalhar pelo Distrito</span>
                  <span>→</span>
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* SECÇÃO 5: COLEÇÃO (INVENTÁRIO & COSMÉTICOS) */}
        {/* ========================================================= */}
        {(activeTab === 'colecao' || (activeTab as any) === 'inventario') && (
          <div className="space-y-8">
            {/* Sub-Filtros do Inventário */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80">
              <div>
                <h3 className="text-sm font-black text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-purple-400" /> Filtrar Inventário
                </h3>
                <p className="text-xs text-slate-400">Gere as tuas personagens, arenas, títulos e reações desbloqueadas.</p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setInventoryFilter('todos')}
                  className={`cursor-pointer px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    inventoryFilter === 'todos'
                      ? 'bg-purple-600 text-white shadow-md font-black'
                      : 'bg-slate-900/80 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  Todos
                </button>
                <button
                  onClick={() => setInventoryFilter('avatars')}
                  className={`cursor-pointer px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    inventoryFilter === 'avatars'
                      ? 'bg-purple-600 text-white shadow-md font-black'
                      : 'bg-slate-900/80 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  Avatares ({unlockedCosmetics.filter((i) => i.category === 'avatars').length})
                </button>
                <button
                  onClick={() => setInventoryFilter('molduras')}
                  className={`cursor-pointer px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    inventoryFilter === 'molduras'
                      ? 'bg-purple-600 text-white shadow-md font-black'
                      : 'bg-slate-900/80 text-purple-300 hover:text-white border border-purple-500/30'
                  }`}
                >
                  Molduras Vivas {ANIMATED_FRAMES.length > 0 ? `(${unlockedCosmetics.filter((i) => i.category === 'molduras').length})` : '(Em breve)'}
                </button>
                <button
                  onClick={() => setInventoryFilter('arenas')}
                  className={`cursor-pointer px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    inventoryFilter === 'arenas'
                      ? 'bg-purple-600 text-white shadow-md font-black'
                      : 'bg-slate-900/80 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  Arenas ({unlockedCosmetics.filter((i) => i.category === 'arenas').length})
                </button>
                <button
                  onClick={() => setInventoryFilter('titulos')}
                  className={`cursor-pointer px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    inventoryFilter === 'titulos'
                      ? 'bg-purple-600 text-white shadow-md font-black'
                      : 'bg-slate-900/80 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  Títulos ({unlockedCosmetics.filter((i) => i.category === 'titulos').length})
                </button>
                <button
                  onClick={() => setInventoryFilter('taunts')}
                  className={`cursor-pointer px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    inventoryFilter === 'taunts'
                      ? 'bg-purple-600 text-white shadow-md font-black'
                      : 'bg-slate-900/80 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  Provocações (💬)
                </button>
                <button
                  onClick={() => setInventoryFilter('ajudas')}
                  className={`cursor-pointer px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    inventoryFilter === 'ajudas'
                      ? 'bg-purple-600 text-white shadow-md font-black'
                      : 'bg-slate-900/80 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  Ajudas &amp; Consumíveis
                </button>
              </div>
            </div>

            {/* SEÇÃO: AJUDAS & CONSUMÍVEIS */}
            {(inventoryFilter === 'todos' || inventoryFilter === 'ajudas') && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-lg font-black text-white flex items-center gap-2">
                      <Zap className="w-5 h-5 text-amber-400" /> Ajudas &amp; Consumíveis em Stock
                    </h2>
                    <p className="text-xs text-slate-400">Power-ups consumíveis ativos para usar durante as tuas partidas do quiz.</p>
                  </div>
                  <Link
                    href="/loja"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400 hover:text-amber-300 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" /> Adquirir Mais na Loja
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* 50/50 Card */}
                  <div className="bg-slate-900/80 border border-slate-800 hover:border-cyan-500/40 rounded-2xl p-4 flex items-center justify-between backdrop-blur-md transition-all shadow-lg">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-black/40 border border-cyan-500/30 flex items-center justify-center text-xl shrink-0">
                        ✨
                      </div>
                      <div>
                        <h3 className="font-bold text-sm text-white">Ajuda 50/50</h3>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-tight">Elimina duas opções erradas instantaneamente.</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      <span className="px-2.5 py-1 rounded-xl bg-cyan-500/20 text-cyan-300 font-mono text-sm font-black border border-cyan-400/40 shadow-inner">
                        x{consumables.help5050 || 0}
                      </span>
                      <Link
                        href="/loja"
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-cyan-500 hover:text-slate-950 text-slate-200 transition-all"
                      >
                        Loja
                      </Link>
                    </div>
                  </div>

                  {/* Congelar Tempo Card */}
                  <div className="bg-slate-900/80 border border-slate-800 hover:border-blue-500/40 rounded-2xl p-4 flex items-center justify-between backdrop-blur-md transition-all shadow-lg">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-black/40 border border-blue-500/30 flex items-center justify-center text-xl shrink-0">
                        ❄️
                      </div>
                      <div>
                        <h3 className="font-bold text-sm text-white">Congelar (+15s)</h3>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-tight">Pausa o cronómetro e dá tempo extra.</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      <span className="px-2.5 py-1 rounded-xl bg-blue-500/20 text-blue-300 font-mono text-sm font-black border border-blue-400/40 shadow-inner">
                        x{consumables.freezeTime || 0}
                      </span>
                      <Link
                        href="/loja"
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-blue-500 hover:text-slate-950 text-slate-200 transition-all"
                      >
                        Loja
                      </Link>
                    </div>
                  </div>

                  {/* Pergunta ao Público Card */}
                  <div className="bg-slate-900/80 border border-slate-800 hover:border-purple-500/40 rounded-2xl p-4 flex items-center justify-between backdrop-blur-md transition-all shadow-lg">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-black/40 border border-purple-500/30 flex items-center justify-center text-xl shrink-0">
                        👥
                      </div>
                      <div>
                        <h3 className="font-bold text-sm text-white">Pergunta ao Público</h3>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-tight">Votação simulada da plateia com percentagens.</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      <span className="px-2.5 py-1 rounded-xl bg-purple-500/20 text-purple-300 font-mono text-sm font-black border border-purple-400/40 shadow-inner">
                        x{consumables.publicVote || 0}
                      </span>
                      <Link
                        href="/loja"
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 hover:bg-purple-500 hover:text-slate-950 text-slate-200 transition-all"
                      >
                        Loja
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SEÇÃO: COSMÉTICOS (AVATARES, MOLDURAS, ARENAS, TÍTULOS) */}
            {inventoryFilter === 'molduras' && ANIMATED_FRAMES.length === 0 ? (
              <div className="w-full max-w-2xl mx-auto my-8 p-8 sm:p-10 rounded-3xl bg-slate-900/80 border border-purple-500/30 backdrop-blur-md text-center shadow-[0_0_30px_rgba(168,85,247,0.15)] flex flex-col items-center justify-center animate-fade-in">
                <div className="w-16 h-16 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center mb-5 text-3xl shadow-[0_0_20px_rgba(168,85,247,0.25)]">
                  ✨
                </div>
                <h3 className="text-xl sm:text-2xl font-black text-white tracking-wide uppercase mb-2">
                  MOLDURAS VIVAS
                </h3>
                <span className="inline-block px-3.5 py-1 rounded-full bg-purple-500/20 border border-purple-500/40 text-purple-300 text-xs font-black uppercase tracking-widest mb-4 shadow-sm">
                  Em breve
                </span>
                <p className="text-sm sm:text-base text-slate-300 max-w-md mx-auto leading-relaxed italic">
                  As novas molduras vivas do Acorda Portugal estão a ser preparadas e estarão disponíveis brevemente.
                </p>
              </div>
            ) : (inventoryFilter === 'todos' || inventoryFilter === 'avatars' || inventoryFilter === 'molduras' || inventoryFilter === 'arenas' || inventoryFilter === 'titulos') && (
              <div>
                <h2 className="text-lg font-black text-white flex items-center gap-2 mb-4">
                  <Star className="w-5 h-5 text-purple-400" /> Coleção de Cosméticos Ativos
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {unlockedCosmetics.map((item) => {
                    const isEquipped = 
                      (item.category === 'avatars' && !isPersonalAvatarUrl(avatar) && (avatar === item.image || equippedAvatarId === item.id || normalizeAvatarId(avatar) === normalizeAvatarId(item.id))) ||
                      (item.category === 'molduras' && (equippedFrame === item.id || (equippedFrame ? FRAME_ALIASES[equippedFrame] === item.id : false))) ||
                      (item.category === 'arenas' && arena === item.id) ||
                      (item.category === 'titulos' && (
                        equippedTitleId === item.id ||
                        resolveTitle(equippedTitleId)?.id === item.id ||
                        title === item.name ||
                        sanitizeTitleName(title).toLowerCase() === sanitizeTitleName(item.name).toLowerCase()
                      ))

                    return (
                      <div 
                        key={item.id}
                        className={`bg-slate-900/80 border rounded-2xl p-4 flex flex-col justify-between backdrop-blur-md transition-all shadow-lg ${
                          isEquipped ? 'border-emerald-500/80 ring-2 ring-emerald-500/40 bg-emerald-950/20' : 'border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded border ${
                              item.badgeColor || 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                            }`}>
                              {item.badge || item.category}
                            </span>
                            {isEquipped ? (
                              <span className="text-[10px] font-black text-emerald-300 bg-emerald-950/80 border border-emerald-500/60 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-sm">
                                <Check className="w-3 h-3 text-emerald-400" /> Equipado ✓
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-slate-400">Desbloqueado</span>
                            )}
                          </div>

                          {/* Preview Adaptada por Tipo */}
                          <div className={cn("w-full rounded-xl bg-black/40 border border-slate-800 flex items-center justify-center mb-3 relative", item.category === 'molduras' ? 'overflow-visible p-4' : 'overflow-hidden')}>
                            {item.category === 'avatars' && item.image ? (
                              <div className="w-full h-36 flex items-center justify-center p-2">
                                <img src={item.image} alt={item.name} className="w-24 h-24 rounded-2xl object-cover border border-slate-700 shadow-md" />
                              </div>
                            ) : item.category === 'molduras' ? (
                              <div className="w-full h-36 flex flex-col items-center justify-center p-2 overflow-visible">
                                <UserAvatar avatarUrl={avatar} activeFrame={item.id} size="lg" showBadge={false} />
                              </div>
                            ) : item.category === 'arenas' ? (
                              <div 
                                className="relative w-full overflow-hidden bg-slate-950 rounded-xl"
                                style={{ aspectRatio: (item as any).aspectRatio || 1.7917 }}
                              >
                                {item.image ? (
                                  <img 
                                    src={item.image} 
                                    alt={item.name} 
                                    className="w-full h-full object-cover block" 
                                  />
                                ) : (
                                  <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center">
                                    <span className="text-3xl mb-1 filter drop-shadow-md">
                                      {item.icon || '🏟️'}
                                    </span>
                                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-300">
                                      {item.name}
                                    </span>
                                  </div>
                                )}
                              </div>
                            ) : item.category === 'titulos' ? (
                              <div className="flex flex-col items-center justify-center p-4 text-center w-full h-36 bg-slate-950">
                                <span className="text-[9px] font-black uppercase tracking-widest text-slate-500 mb-1.5 flex items-center gap-1">
                                  <Trophy className="w-3 h-3 text-amber-400" /> TÍTULO OFICIAL
                                </span>
                                <span className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wide border shadow-md ${
                                  item.badgeColor || 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                }`}>
                                  « {item.name} »
                                </span>
                              </div>
                            ) : (
                              <div className="h-36 flex items-center justify-center text-slate-400">
                                {item.name}
                              </div>
                            )}
                          </div>

                          <h3 className="font-bold text-sm text-white">{item.name}</h3>
                          <p className="text-xs text-slate-400 mt-1 line-clamp-2">{item.description}</p>
                          {(item as any).meaning && (
                            <p className="text-[11px] text-amber-300/90 italic mt-1 font-medium border-l border-amber-500/50 pl-1.5 leading-snug line-clamp-2">
                              “{(item as any).meaning}”
                            </p>
                          )}
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-end">
                          {isEquipped ? (
                            <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" /> Em Uso Atualmente
                            </span>
                          ) : (
                            <button
                              onClick={() => handleEquipItem(item)}
                              className="cursor-pointer px-4 py-1.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-md transition-all active:scale-95 flex items-center gap-1"
                            >
                              Equipar
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* SEÇÃO: EMOTES & REAÇÕES 1V1 (8 SLOTS EQUIPADOS) */}
            {(inventoryFilter === 'todos' || inventoryFilter === 'taunts') && (
              <div className="space-y-6">
                {/* 1. PAINEL DE 8 SLOTS EQUIPADOS NO HUD 1V1 */}
                <div className="p-5 rounded-3xl bg-gradient-to-br from-slate-900/90 via-slate-900 to-purple-950/30 border border-purple-500/30 shadow-2xl backdrop-blur-xl">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div>
                      <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                        <MessageSquare className="w-5 h-5 text-purple-400" /> 4 Atalhos de Provocações & Reações (1v1)
                      </h2>
                      <p className="text-xs text-slate-400">Estes 4 atalhos rápidos ficam imediatamente disponíveis no botão 💬 durante as tuas partidas 1v1 em tempo real.</p>
                    </div>
                    <span className="text-xs font-black px-3 py-1 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-500/40 shrink-0">
                      {Math.min(4, equippedEmotes.length)} / 4 Atalhos Ativos
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {Array.from({ length: 4 }).map((_, slotIdx) => {
                      const emoteId = equippedEmotes[slotIdx]
                      const emote = emoteId ? getEmoteById(emoteId) : null

                      return (
                        <div
                          key={slotIdx}
                          className={cn(
                            'relative flex flex-col justify-between p-3 rounded-2xl border transition-all min-h-[95px]',
                            emote
                              ? 'bg-slate-950/80 border-purple-500/40 shadow-lg shadow-purple-950/30'
                              : 'bg-slate-950/30 border-dashed border-slate-800 items-center justify-center text-center'
                          )}
                        >
                          <span className="absolute top-2 left-2 text-[9px] font-black uppercase text-slate-500">
                            Slot {slotIdx + 1}
                          </span>

                          {emote ? (
                            <>
                              <button
                                onClick={() => handleUnequipEmote(emote.id)}
                                title="Desequipar deste slot"
                                className="absolute top-2 right-2 text-slate-400 hover:text-rose-400 p-0.5 rounded transition cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>

                              <div className="mt-3 flex items-center gap-2">
                                <span className="text-2xl">{emote.emoji}</span>
                                <div className="min-w-0">
                                  <p className="font-display text-xs font-black text-white truncate">{emote.label}</p>
                                  <span className={cn('text-[8px] font-bold px-1.5 py-0.2 rounded border inline-block mt-0.5', getEmoteRarityBadge(emote.rarity))}>
                                    {emote.rarity}
                                  </span>
                                </div>
                              </div>
                            </>
                          ) : (
                            <span className="text-[11px] font-bold text-slate-600">Vazio</span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* 2. CATÁLOGO DE TODOS OS EMOTES DISPONÍVEIS */}
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-base font-black text-white flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-emerald-400" /> Todos os Emotes Desbloqueados & da Coleção
                      </h3>
                      <p className="text-xs text-slate-400">Equipa ou testa as animações das tuas reações antes de entrar na arena 1v1.</p>
                    </div>
                    <Link
                      href="/loja"
                      className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400 hover:text-emerald-300 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> Obter Mais na Loja
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {OFFICIAL_EMOTES.map((emote) => {
                      const isUnlocked =
                        emote.id === 'pack_basico' ||
                        DEFAULT_EQUIPPED_EMOTES.includes(emote.id) ||
                        inventory.taunts.includes(emote.id) ||
                        unlockedItems.includes(emote.id)
                      const isEquipped = equippedEmotes.includes(emote.id)

                      return (
                        <div
                          key={emote.id}
                          className={cn(
                            'p-4 rounded-2xl border backdrop-blur-md shadow-xl transition-all flex flex-col justify-between',
                            isEquipped
                              ? 'bg-gradient-to-br from-slate-900/90 to-purple-950/40 border-purple-500/60 ring-2 ring-purple-500/20'
                              : isUnlocked
                              ? 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
                              : 'bg-slate-950/60 border-slate-800 opacity-60'
                          )}
                        >
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <span className={cn('text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded border', getEmoteRarityBadge(emote.rarity))}>
                                {emote.rarity}
                              </span>
                              {isEquipped ? (
                                <span className="text-[10px] font-black text-purple-300 bg-purple-950/80 border border-purple-500/60 px-2 py-0.5 rounded-full flex items-center gap-1">
                                  <Check className="w-3 h-3" /> Equipado
                                </span>
                              ) : isUnlocked ? (
                                <span className="text-[10px] font-bold text-emerald-400">Desbloqueado</span>
                              ) : (
                                <span className="text-[10px] font-bold text-amber-400 font-mono">€{emote.price.toLocaleString('pt-PT')}</span>
                              )}
                            </div>

                            {/* Preview Animation Bubble */}
                            <div className="relative w-full h-28 rounded-xl bg-slate-950/90 border border-slate-800 p-3 flex flex-col items-center justify-center mb-3 overflow-hidden">
                              <div className={cn(
                                'transition-all duration-300 transform',
                                testingEmoteId === emote.id ? 'scale-115 animate-bounce' : 'scale-100'
                              )}>
                                <div className="flex items-center gap-2 rounded-2xl bg-slate-900 border border-white/20 px-3.5 py-1.5 shadow-lg">
                                  <span className="text-2xl">{emote.emoji}</span>
                                  <span className="font-display text-xs font-black text-white">{emote.label}</span>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  playEmoteSound(emote.label)
                                  setTestingEmoteId(emote.id)
                                  setTimeout(() => setTestingEmoteId(null), 2500)
                                }}
                                className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-black text-[9px] uppercase tracking-wider flex items-center gap-1 transition cursor-pointer"
                              >
                                <Sparkles className="w-2.5 h-2.5 text-purple-300" />
                                <span>{testingEmoteId === emote.id ? 'A Testar...' : 'Testar'}</span>
                              </button>
                            </div>

                            <h4 className="font-display text-sm font-black text-white">{emote.text}</h4>
                            <p className="text-[11px] text-slate-400 mt-0.5">Reação rápida ({emote.category}).</p>
                          </div>

                          <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-end">
                            {isEquipped ? (
                              <button
                                onClick={() => handleUnequipEmote(emote.id)}
                                className="cursor-pointer px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-rose-600/80 text-rose-300 hover:text-white transition-all shadow-sm"
                              >
                                Desequipar
                              </button>
                            ) : isUnlocked ? (
                              <button
                                onClick={() => handleEquipEmote(emote.id)}
                                className="cursor-pointer px-3.5 py-1.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-md transition-all active:scale-95 flex items-center gap-1"
                              >
                                Equipar no Slot
                              </button>
                            ) : (
                              <Link
                                href="/loja"
                                className="text-xs font-bold text-amber-300 bg-amber-500/20 border border-amber-500/40 px-3 py-1.5 rounded-xl hover:bg-amber-500/30 transition-all shadow-sm flex items-center gap-1"
                              >
                                <span>Comprar na Loja</span>
                                <span>→</span>
                              </Link>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* SECÇÃO 3: ESTATÍSTICAS COMPLETAS & POR CATEGORIA */}
        {/* ========================================================= */}
        {activeTab === 'estatisticas' && (
          <div className="space-y-6 animate-fade-in">
            {/* Resumo Global de Métricas de Jogo */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-md flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-bold text-slate-400 uppercase">Partidas</span>
                <span className="text-xl font-mono font-black text-white mt-1">{totalGames}</span>
                <span className="text-[10px] text-slate-500">Total jogado</span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-md flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-bold text-emerald-400 uppercase">Vitórias 1v1</span>
                <span className="text-xl font-mono font-black text-emerald-400 mt-1">{wins}</span>
                <span className="text-[10px] text-slate-500">Duelos ganhos</span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-md flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-bold text-rose-400 uppercase">Derrotas</span>
                <span className="text-xl font-mono font-black text-rose-400 mt-1">{losses}</span>
                <span className="text-[10px] text-slate-500">Duelos perdidos</span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-md flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-bold text-cyan-400 uppercase">Taxa Vitória</span>
                <span className="text-xl font-mono font-black text-cyan-300 mt-1">{winRate}%</span>
                <span className="text-[10px] text-slate-500">Eficácia 1v1</span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-md flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-bold text-amber-400 uppercase">Precisão</span>
                <span className="text-xl font-mono font-black text-amber-300 mt-1">{accuracyRate}%</span>
                <span className="text-[10px] text-slate-500">Respostas certas</span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 shadow-md flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-bold text-purple-400 uppercase">Tempo Médio</span>
                <span className="text-xl font-mono font-black text-purple-300 mt-1">{avgResponseTime}</span>
                <span className="text-[10px] text-slate-500">Por questão</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-white flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-emerald-400" /> Domínio por Categoria de Conhecimento
                </h2>
                <p className="text-xs text-slate-400">Analisa a tua taxa de acerto e evolução em cada tema de Portugal.</p>
              </div>
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <span className="text-xs font-bold px-3 py-1 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  {totalAnswered} Respondidas
                </span>
                {totalOfficialQuestions !== null && totalOfficialQuestions > 0 && (
                  <span className="text-xs font-bold px-3 py-1 rounded-xl bg-slate-800 text-slate-300 border border-slate-700">
                    {totalOfficialQuestions.toLocaleString('pt-PT')} no Jogo
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {categoryStats.map((cat) => (
                <div
                  key={cat.id}
                  className={cn(
                    'p-5 rounded-2xl border bg-slate-900/90 backdrop-blur-md shadow-xl transition-all relative overflow-hidden',
                    cat.borderColor,
                  )}
                >
                  <div className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${cat.gradient} rounded-full blur-2xl pointer-events-none`} />

                  <div className="flex items-center justify-between mb-3 relative z-10">
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">{cat.icon}</span>
                      <div>
                        <h3 className="font-black text-sm text-white">{cat.name}</h3>
                        <span className="text-[10px] font-bold text-slate-400">{cat.levelName}</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-lg font-black text-white font-mono">{cat.accuracy}%</span>
                      <p className="text-[10px] text-slate-400">Acerto</p>
                    </div>
                  </div>

                  {/* Barra de Progresso */}
                  <div className="w-full bg-slate-950 rounded-full h-2.5 border border-slate-800 overflow-hidden mb-3">
                    <div
                      className={cn('h-full rounded-full transition-all duration-700', cat.barColor)}
                      style={{ width: `${cat.accuracy}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-slate-800">
                    <span>Respondidas: <strong>{cat.answered}</strong></span>
                    <span>Corretas: <strong className="text-emerald-400">{cat.correct}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* ABA 3: CONQUISTAS & PRESTÍGIO (COM SISTEMA DE CLAIM) */}
        {/* ========================================================= */}
        {activeTab === 'conquistas' && (
          <div className="space-y-6">
            {/* COLEÇÃO HISTÓRICA OFICIAL: TROFÉUS & TÍTULOS DE GRANDES EVENTOS */}
            <PortoLisboaHistoricalCollection profile={profile} />

            {/* Header da Aba Conquistas com Progresso Global */}
            <div className="p-5 sm:p-6 rounded-3xl bg-slate-900/90 border border-amber-500/40 shadow-2xl backdrop-blur-md relative overflow-hidden">
              <div className="absolute top-0 right-0 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 relative z-10">
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
                    <Trophy className="w-6 h-6 text-amber-400 drop-shadow-[0_0_10px_rgba(245,158,11,0.5)]" />
                    Quadro de Conquistas &amp; Prestígio
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Conclui desafios nacionais para ganhar moedas, títulos honoríficos e ajudas de jogo.
                  </p>
                </div>

                <div className="text-left sm:text-right shrink-0">
                  <span className="text-sm font-black text-amber-300 font-mono">
                    {completedAchievementsCount} / {totalAchievementsCount} Desbloqueadas ({globalProgressPercentage}%)
                  </span>
                  {claimableCount > 0 && (
                    <p className="text-xs font-black text-emerald-400 flex items-center sm:justify-end gap-1 mt-0.5 animate-pulse">
                      <Gift className="w-3.5 h-3.5" /> {claimableCount} {claimableCount === 1 ? 'Recompensa pronta' : 'Recompensas prontas'} para reclamar!
                    </p>
                  )}
                </div>
              </div>

              {/* Barra de Progresso Dourada Global */}
              <div className="w-full bg-slate-950 rounded-full h-3.5 border border-slate-800 p-0.5 overflow-hidden shadow-inner relative z-10">
                <div
                  className="bg-gradient-to-r from-amber-500 via-yellow-400 to-emerald-400 h-full rounded-full transition-all duration-1000 shadow-[0_0_15px_rgba(245,158,11,0.5)]"
                  style={{ width: `${globalProgressPercentage}%` }}
                />
              </div>

              {/* Filtros por Categoria de Conquista */}
              <div className="flex flex-wrap gap-1.5 mt-5 pt-4 border-t border-slate-800/80 relative z-10">
                {[
                  { id: 'todas', label: 'Todas' },
                  { id: 'geral', label: 'Geral' },
                  { id: 'duelos', label: 'Duelos 1v1' },
                  { id: 'sequencias', label: 'Sequências' },
                  { id: 'categorias', label: 'Categorias' },
                  { id: 'distritos', label: 'Distritos' },
                  { id: 'economia', label: 'Economia' },
                  { id: 'maluco', label: 'Modo Maluco' },
                  { id: 'especiais', label: 'Especiais' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setAchievementCategory(f.id as AchievementCategory)}
                    className={cn(
                      'cursor-pointer px-3 py-1.5 rounded-xl text-xs font-bold transition-all',
                      achievementCategory === f.id
                        ? 'bg-amber-500 text-slate-950 font-black shadow-md shadow-amber-500/20'
                        : 'bg-slate-950/80 text-slate-400 hover:text-white border border-slate-800',
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Grelha de Conquistas */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredAchievements.map((ach) => {
                const percent = Math.min(100, Math.round((ach.currentProgress / ach.maxProgress) * 100))

                return (
                  <div
                    key={ach.id}
                    className={cn(
                      'p-5 rounded-2xl border backdrop-blur-md shadow-xl transition-all flex flex-col justify-between relative overflow-hidden',
                      ach.canClaim
                        ? 'bg-gradient-to-br from-amber-950/30 via-slate-900/90 to-emerald-950/30 border-amber-500/70 ring-2 ring-amber-500/40 shadow-amber-500/10'
                        : ach.isClaimed
                          ? 'bg-slate-900/90 border-emerald-500/30'
                          : ach.isCompleted
                            ? 'bg-slate-900/80 border-slate-700'
                            : 'bg-slate-950/60 border-slate-800/80 opacity-75',
                    )}
                  >
                    <div>
                      {/* Top Row: Icon, Category Badge & Status */}
                      <div className="flex items-start justify-between gap-3 mb-2.5">
                        <div className="flex items-center gap-3">
                          <div className={cn(
                            'w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0 border shadow-inner',
                            ach.canClaim
                              ? 'bg-amber-500/20 border-amber-500/40 text-amber-300 animate-bounce'
                              : ach.isClaimed
                                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                                : 'bg-slate-800/80 border-slate-700 text-slate-400',
                          )}>
                            {ach.icon}
                          </div>

                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-black text-sm text-white">{ach.title}</h3>
                              <span className="text-[10px] font-bold px-2 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700">
                                {ach.categoryLabel}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{ach.description}</p>
                          </div>
                        </div>
                      </div>

                      {/* Middle: Progress Bar */}
                      <div className="my-3 space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-slate-400">Progresso</span>
                          <span className={ach.isCompleted ? 'text-emerald-400 font-black' : 'text-slate-400'}>
                            {ach.currentProgress.toLocaleString('pt-PT')} / {ach.maxProgress.toLocaleString('pt-PT')} ({percent}%)
                          </span>
                        </div>
                        <div className="w-full bg-slate-950 rounded-full h-2 border border-slate-800 overflow-hidden">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all duration-700',
                              ach.canClaim
                                ? 'bg-gradient-to-r from-amber-400 to-emerald-400 animate-pulse'
                                : ach.isClaimed
                                  ? 'bg-emerald-500'
                                  : 'bg-primary/80',
                            )}
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Bottom: Rewards & Action Claim Button */}
                    <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5">
                      {/* Badges de Recompensa */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {ach.reward.coins > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-[11px] font-black text-amber-300 shadow-sm">
                            <span>🪙</span> +{ach.reward.coins.toLocaleString('pt-PT')} €
                          </span>
                        )}

                        {ach.reward.title && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-500/20 border border-purple-500/40 text-[11px] font-black text-purple-300 shadow-sm">
                            <span>🏷️</span> «{ach.reward.title}»
                          </span>
                        )}

                        {ach.reward.utilities?.fiftyFifty && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-400/40 text-[11px] font-black text-cyan-300 shadow-sm">
                            <span>✨</span> +{ach.reward.utilities.fiftyFifty}x 50/50
                          </span>
                        )}

                        {ach.reward.utilities?.freezeTime && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/20 border border-blue-400/40 text-[11px] font-black text-blue-300 shadow-sm">
                            <span>⏳</span> +{ach.reward.utilities.freezeTime}x Congelar
                          </span>
                        )}
                      </div>

                      {/* Botão de Reclamação */}
                      <div>
                        {ach.canClaim ? (
                          <button
                            type="button"
                            onClick={() => handleClaimAchievement(ach)}
                            className="cursor-pointer px-4 py-1.5 rounded-xl text-xs font-black bg-gradient-to-r from-amber-500 via-yellow-400 to-emerald-500 text-slate-950 shadow-lg shadow-amber-500/30 hover:scale-105 active:scale-95 transition-all flex items-center gap-1.5 animate-pulse"
                          >
                            <Gift className="w-3.5 h-3.5 fill-current" />
                            <span>Reclamar Prémio</span>
                          </button>
                        ) : ach.isClaimed ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-500/40 px-2.5 py-1 rounded-xl">
                            <CheckCheck className="w-3.5 h-3.5 text-emerald-400" /> Reclamado
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-slate-500 bg-slate-950 px-2.5 py-1 rounded-xl border border-slate-800">
                            Em Progresso
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* ABA 4: HISTÓRICO DE DUELOS & COMPRAS */}
        {/* ========================================================= */}
        {activeTab === 'historico' && (
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-5 shadow-xl">
            {/* Seletor de Sub-Abas do Histórico */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHistoricoSubTab('duelos')}
                  className={cn(
                    "cursor-pointer px-4 py-2 rounded-xl font-black text-xs transition-all flex items-center gap-2",
                    historicoSubTab === 'duelos'
                      ? "bg-purple-600 text-white shadow-md shadow-purple-600/30 ring-1 ring-purple-400"
                      : "bg-slate-800/80 text-slate-400 hover:text-white border border-slate-700/60"
                  )}
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>Duelos 1v1</span>
                </button>

                <button
                  type="button"
                  onClick={() => setHistoricoSubTab('compras')}
                  className={cn(
                    "cursor-pointer px-4 py-2 rounded-xl font-black text-xs transition-all flex items-center gap-2",
                    historicoSubTab === 'compras'
                      ? "bg-amber-500 text-slate-950 shadow-md shadow-amber-500/30 ring-1 ring-amber-300"
                      : "bg-slate-800/80 text-slate-400 hover:text-white border border-slate-700/60"
                  )}
                >
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  <span>Histórico de Compras (Google Play)</span>
                </button>
              </div>

              {historicoSubTab === 'duelos' ? (
                <span className="text-xs text-slate-400">
                  Total: {gameStats.totalDuels1v1} Duelos
                </span>
              ) : (
                <button
                  type="button"
                  onClick={fetchPurchaseHistory}
                  disabled={isLoadingHistory}
                  className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs transition border border-slate-700 disabled:opacity-50"
                  title="Atualizar histórico"
                >
                  <RefreshCw className={cn("w-3 h-3 text-amber-400", isLoadingHistory && "animate-spin")} />
                  <span>Atualizar</span>
                </button>
              )}
            </div>

            {/* Visualização: Duelos 1v1 */}
            {historicoSubTab === 'duelos' && (
              <div className="space-y-4">
                {/* Resumo Estatístico do Histórico 1v1 */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-center">
                    <span className="text-xs text-slate-400 font-bold block mb-1">Vitórias</span>
                    <span className="text-lg font-black text-emerald-400">
                      {gameStats.wins1v1}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-center">
                    <span className="text-xs text-slate-400 font-bold block mb-1">Derrotas</span>
                    <span className="text-lg font-black text-rose-400">
                      {gameStats.losses1v1}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 text-center">
                    <span className="text-xs text-slate-400 font-bold block mb-1">Taxa de Vitória</span>
                    <span className="text-lg font-black text-cyan-400">
                      {gameStats.winRate}%
                    </span>
                  </div>
                </div>

                {gameStats.totalDuels1v1 === 0 && (
                  <div className="p-8 text-center bg-slate-950/40 rounded-2xl border border-slate-800/60 space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-purple-500/15 text-purple-400 border border-purple-500/30 flex items-center justify-center mx-auto text-xl">
                      ⚔️
                    </div>
                    <p className="text-sm font-bold text-slate-300">Nenhum duelo registado ainda</p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Entra na Arena de Duelos 1v1 para desafiar outros jogadores e acumular vitórias no teu histórico oficial.
                    </p>
                    <Link
                      href="/jogar/duelo"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs uppercase tracking-wider transition shadow-lg shadow-purple-600/30"
                    >
                      <Swords className="w-4 h-4" /> Jogar Duelo 1v1
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* Visualização: Histórico de Compras Google Play */}
            {historicoSubTab === 'compras' && (
              <div className="space-y-4">
                {isLoadingHistory ? (
                  <div className="p-8 text-center bg-slate-950/40 rounded-2xl border border-slate-800/60 space-y-2">
                    <RefreshCw className="w-6 h-6 text-amber-400 animate-spin mx-auto" />
                    <p className="text-xs text-slate-400">A carregar histórico oficial de transações...</p>
                  </div>
                ) : historyError ? (
                  <div className="p-6 text-center bg-rose-500/10 rounded-2xl border border-rose-500/30 text-rose-300 space-y-2">
                    <AlertCircle className="w-6 h-6 mx-auto text-rose-400" />
                    <p className="text-xs font-bold">{historyError}</p>
                    <button
                      type="button"
                      onClick={fetchPurchaseHistory}
                      className="cursor-pointer px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white transition"
                    >
                      Tentar novamente
                    </button>
                  </div>
                ) : purchaseHistory.length === 0 ? (
                  <div className="p-8 text-center bg-slate-950/40 rounded-2xl border border-slate-800/60 space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto text-xl">
                      🟡
                    </div>
                    <p className="text-sm font-bold text-slate-300">Nenhuma compra registada</p>
                    <p className="text-xs text-slate-400 max-w-sm mx-auto">
                      Todas as transações oficiais de Acordas e passes validadas pela Google Play Store aparecerão aqui com data, recibo e comprovativo.
                    </p>
                    <Link
                      href="/loja?tab=comprar_acordas"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider transition shadow-lg shadow-amber-500/20"
                    >
                      <Coins className="w-4 h-4" /> Comprar Acordas na Loja
                    </Link>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950/50 p-1">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400 uppercase text-[10px] tracking-wider bg-slate-900/40">
                          <th className="p-3 font-bold">Data</th>
                          <th className="p-3 font-bold">Produto</th>
                          <th className="p-3 font-bold text-center">Acordas</th>
                          <th className="p-3 font-bold text-right">Preço</th>
                          <th className="p-3 font-bold text-right">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/50">
                        {purchaseHistory.map((tx) => (
                          <tr key={tx.id} className="hover:bg-slate-800/40 transition-colors">
                            <td className="p-3 text-slate-400 font-mono text-[11px] whitespace-nowrap">
                              {tx.date}
                            </td>
                            <td className="p-3 font-bold text-white whitespace-nowrap">
                              {tx.productName}
                            </td>
                            <td className="p-3 text-center whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 font-black text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20">
                                <span>+{tx.acordasGranted?.toLocaleString('pt-PT')}</span>
                                <span className="text-[10px] text-amber-400">🟡</span>
                              </span>
                            </td>
                            <td className="p-3 text-right font-bold text-slate-300 whitespace-nowrap">
                              {tx.priceEur}
                            </td>
                            <td className="p-3 text-right whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-md border border-emerald-500/30">
                                <ShieldCheck className="w-3 h-3" /> {tx.status || 'Concluída'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* SECÇÃO: SEGURANÇA E CONTA */}
      {/* ========================================================= */}
      <div className="w-full max-w-5xl mt-12 pt-8 border-t border-slate-800/80">
        <div className="p-6 sm:p-7 rounded-3xl bg-slate-900/60 border border-slate-800 shadow-xl backdrop-blur-md">
          {/* Cabeçalho da Secção */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 flex items-center justify-center shadow-inner">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-black text-white">Segurança e conta</h4>
                <p className="text-xs text-slate-400">Gere o teu método de acesso, credenciais e verificação de identidade.</p>
              </div>
            </div>

            {isGoogleUser ? (
              <span className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-xs font-bold shadow-sm">
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                Conta Google
              </span>
            ) : (
              <span className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold shadow-sm">
                <Mail className="w-3.5 h-3.5" />
                Conta Email / Palavra-passe
              </span>
            )}
          </div>

          {/* Grelha de Informações de Segurança */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            {/* Bloco 1: Email */}
            <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">Email da Conta</span>
                <p className="text-sm font-bold text-white truncate">{user?.email || 'Nenhum email associado'}</p>
                
                {/* Estado de Verificação */}
                <div className="mt-2.5 flex items-center gap-2">
                  {user?.emailVerified ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Email verificado
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] font-bold">
                      <AlertTriangle className="w-3.5 h-3.5" /> Email não verificado
                    </span>
                  )}
                </div>

                {!user?.emailVerified && !isGoogleUser && (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={handleSendVerification}
                      disabled={isSendingVerification}
                      className="cursor-pointer text-xs font-bold text-cyan-400 hover:text-cyan-300 bg-cyan-950/40 border border-cyan-800/60 hover:border-cyan-500/50 px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
                    >
                      <RefreshCw className={cn("w-3 h-3", isSendingVerification && "animate-spin")} />
                      <span>{isSendingVerification ? 'A enviar...' : 'Reenviar email de verificação'}</span>
                    </button>
                    {verificationSentMessage && (
                      <p className="text-[11px] text-emerald-400 font-medium mt-1.5">{verificationSentMessage}</p>
                    )}
                    {verificationError && (
                      <p className="text-[11px] text-rose-400 font-medium mt-1.5">{verificationError}</p>
                    )}
                  </div>
                )}
              </div>

              {!isGoogleUser && (
                <div className="mt-4 pt-3 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => {
                      setEmailErrorMessage(null)
                      setEmailSuccessMessage(null)
                      setIsEmailModalOpen(true)
                    }}
                    className="cursor-pointer px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 active:scale-95"
                  >
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    <span>Alterar email</span>
                  </button>
                </div>
              )}
            </div>

            {/* Bloco 2: Palavra-passe / Google Info */}
            <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  {isGoogleUser ? 'Método de Autenticação' : 'Palavra-passe'}
                </span>

                {isGoogleUser ? (
                  <div className="mt-1">
                    <p className="text-sm font-bold text-slate-200">Esta conta utiliza o Google para autenticação.</p>
                    <p className="text-xs text-slate-400 mt-1">A gestão de credenciais e segurança é assegurada diretamente pela Google.</p>
                  </div>
                ) : (
                  <div>
                    <p className="text-sm font-mono tracking-widest text-slate-300 font-bold">••••••••••••</p>
                    <p className="text-[11px] text-slate-400 mt-1">Protegida por cifra padrão Firebase Authentication.</p>
                  </div>
                )}
              </div>

              {!isGoogleUser && (
                <div className="mt-4 pt-3 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => {
                      setPasswordErrorMessage(null)
                      setPasswordSuccessMessage(null)
                      setIsPasswordModalOpen(true)
                    }}
                    className="cursor-pointer px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 active:scale-95"
                  >
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Alterar palavra-passe</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Zona de Perigo & Ações Globais da Conta */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-800/80">
            <p className="text-xs text-slate-400 text-center sm:text-left">
              Conectado como <strong>{user?.email || displayName}</strong> • Todos os dados guardados em nuvem.
            </p>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('historico')
                  setHistoricoSubTab('compras')
                  if (typeof window !== 'undefined') {
                    window.scrollTo({ top: 350, behavior: 'smooth' })
                  }
                }}
                className="cursor-pointer px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
              >
                <Coins className="w-3.5 h-3.5" />
                <span>Histórico de Compras</span>
              </button>

              <button
                type="button"
                onClick={() => setIsLogoutModalOpen(true)}
                className="cursor-pointer px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all shadow-sm active:scale-95"
              >
                Terminar Sessão
              </button>

              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(true)}
                className="cursor-pointer px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Eliminar Conta</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* SECÇÃO: SUPORTE & REPORTE DE PROBLEMAS */}
      {/* ========================================================= */}
      <div className="w-full max-w-5xl mt-6">
        <div className="relative overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-br from-slate-900/90 via-slate-900/70 to-emerald-950/40 p-6 sm:p-8 text-center backdrop-blur-2xl shadow-xl">
          <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-emerald-500/10 blur-3xl" />
          <div className="pointer-events-none absolute -left-12 -bottom-12 h-36 w-36 rounded-full bg-cyan-500/10 blur-3xl" />

          <div className="relative z-10 max-w-xl mx-auto">
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-rose-300 mb-3">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Problemas &amp; Assistência</span>
            </div>

            <h4 className="font-display text-xl sm:text-2xl font-black uppercase text-white">
              Precisas de Ajuda ou Encontraste um Erro?
            </h4>
            <p className="mt-2 text-xs sm:text-sm text-slate-400 font-medium leading-relaxed">
              A nossa equipa está pronta para ajudar. Reporta qualquer anomalia técnica ou entra em contacto direto.
            </p>

            <div className="mt-5 flex flex-col items-center justify-center">
              <a
                href={`mailto:suporte@acordaportugal.pt?subject=${encodeURIComponent('[Reporte de Erro / Suporte] - Acorda Portugal')}&body=${encodeURIComponent(`Descrição detalhada do problema:\n\n---\nNome de Utilizador (se aplicável): ${displayName || user?.displayName || ''}\nDispositivo / Navegador:`)}`}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-2xl bg-emerald-500 px-7 py-3.5 font-display text-xs sm:text-sm font-black uppercase tracking-wider text-slate-950 hover:scale-105 hover:brightness-110 shadow-xl shadow-emerald-500/25 transition cursor-pointer"
              >
                <AlertCircle className="h-4 w-4 text-slate-950" />
                <span>⚠️ REPORTAR UM PROBLEMA</span>
              </a>

              <p className="mt-4 text-xs text-slate-400">
                Para suporte geral, dúvidas ou parcerias:{' '}
                <a
                  href="mailto:suporte@acordaportugal.pt"
                  className="underline hover:opacity-80 transition-opacity text-emerald-400"
                >
                  suporte@acordaportugal.pt
                </a>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* MODAL: ALTERAR EMAIL */}
      {/* ========================================================= */}
      {isEmailModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-slate-950 border border-slate-800 rounded-3xl p-5 sm:p-7 landscape:p-4 shadow-2xl text-white">
            <h3 className="text-lg font-black text-white flex items-center gap-2 mb-1">
              <Mail className="w-5 h-5 text-indigo-400" /> Alterar Email da Conta
            </h3>
            <p className="text-xs text-slate-400 mb-5">
              Email atual: <strong>{user?.email}</strong>
            </p>

            {emailErrorMessage && (
              <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-bold text-rose-400 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{emailErrorMessage}</span>
              </div>
            )}

            {emailSuccessMessage && (
              <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-bold text-emerald-400 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{emailSuccessMessage}</span>
              </div>
            )}

            <form onSubmit={handleUpdateEmail} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Novo Endereço de Email
                </label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  required
                  placeholder="novo.email@exemplo.pt"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-indigo-400 focus:outline-none text-sm text-white font-medium shadow-inner"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Confirmar Novo Email
                </label>
                <input
                  type="email"
                  value={confirmNewEmail}
                  onChange={(e) => setConfirmNewEmail(e.target.value)}
                  required
                  placeholder="Confirma o novo email"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-indigo-400 focus:outline-none text-sm text-white font-medium shadow-inner"
                />
              </div>

              {emailRequiresRecentLogin && (
                <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-500/40">
                  <label className="block text-xs font-bold text-amber-300 mb-1.5">
                    Palavra-passe Atual (Confirmação de Segurança)
                  </label>
                  <input
                    type="password"
                    value={emailCurrentPassword}
                    onChange={(e) => setEmailCurrentPassword(e.target.value)}
                    required
                    placeholder="A tua palavra-passe atual"
                    className="w-full px-4 py-2 rounded-lg bg-slate-900 border border-amber-500/50 focus:border-amber-400 focus:outline-none text-sm text-white font-medium"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsEmailModalOpen(false)}
                  className="cursor-pointer px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white transition-colors"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={emailLoading}
                  className="cursor-pointer px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs shadow-lg transition-all active:scale-95 disabled:opacity-50"
                >
                  {emailLoading ? 'A processar...' : 'Guardar Novo Email'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: ALTERAR PALAVRA-PASSE */}
      {/* ========================================================= */}
      {isPasswordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-slate-950 border border-slate-800 rounded-3xl p-5 sm:p-7 landscape:p-4 shadow-2xl text-white">
            <h3 className="text-lg font-black text-white flex items-center gap-2 mb-1">
              <Lock className="w-5 h-5 text-indigo-400" /> Alterar Palavra-passe
            </h3>
            <p className="text-xs text-slate-400 mb-5">
              Introduz a tua palavra-passe atual para definir uma nova chave de acesso.
            </p>

            {passwordErrorMessage && (
              <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-bold text-rose-400 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{passwordErrorMessage}</span>
              </div>
            )}

            {passwordSuccessMessage && (
              <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-bold text-emerald-400 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{passwordSuccessMessage}</span>
              </div>
            )}

            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Palavra-passe Atual
                </label>
                <div className="relative">
                  <input
                    type={showCurrentPass ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                    placeholder="A tua palavra-passe atual"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-indigo-400 focus:outline-none text-sm text-white font-medium pr-10 shadow-inner"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPass(!showCurrentPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                  >
                    {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Nova Palavra-passe
                </label>
                <div className="relative">
                  <input
                    type={showNewPass ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={6}
                    required
                    placeholder="Mínimo 6 caracteres"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-indigo-400 focus:outline-none text-sm text-white font-medium pr-10 shadow-inner"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass(!showNewPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                  >
                    {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Confirmar Nova Palavra-passe
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPass ? 'text' : 'password'}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    minLength={6}
                    required
                    placeholder="Confirma a nova palavra-passe"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-indigo-400 focus:outline-none text-sm text-white font-medium pr-10 shadow-inner"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPass(!showConfirmPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                  >
                    {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsPasswordModalOpen(false)}
                  className="cursor-pointer px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white transition-colors"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={passwordLoading}
                  className="cursor-pointer px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs shadow-lg transition-all active:scale-95 disabled:opacity-50"
                >
                  {passwordLoading ? 'A guardar...' : 'Alterar Palavra-passe'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 1: EDITAR PERFIL */}
      {/* ========================================================= */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto bg-slate-950 border border-slate-800 rounded-3xl p-5 sm:p-7 landscape:p-4 shadow-2xl text-white">
            <h3 className="text-lg font-black text-white flex items-center gap-2 mb-1">
              <Edit3 className="w-5 h-5 text-emerald-400" /> Editar Perfil
            </h3>
            <p className="text-xs text-slate-400 mb-5">Personaliza o teu nome, distrito de origem e avatar ativo.</p>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              {/* Nome */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Nome de Exibição (Nickname)
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={24}
                  required
                  placeholder="O teu nome no jogo"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-emerald-400 focus:outline-none text-sm text-white font-medium shadow-inner"
                />
              </div>

              {/* Distrito e Cidade Permanentes / Imutáveis */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Distrito de Representação
                  </label>
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-sm text-amber-300 font-bold shadow-inner">
                    <div className="flex items-center gap-2 truncate">
                      <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="truncate">{district || profile?.district || 'Portugal'}</span>
                    </div>
                    <span className="flex items-center gap-1 text-[10px] font-mono uppercase bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded-lg border border-amber-500/40 shrink-0">
                      <Lock className="w-3 h-3" />
                      Imutável
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    Cidade de Representação
                  </label>
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-sm text-cyan-300 font-bold shadow-inner">
                    <div className="flex items-center gap-2 truncate">
                      <Building2 className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span className="truncate">{profile?.city || profile?.representedCity || district || 'Portugal'}</span>
                    </div>
                    <span className="flex items-center gap-1 text-[10px] font-mono uppercase bg-cyan-500/20 text-cyan-400 px-2 py-0.5 rounded-lg border border-cyan-500/40 shrink-0">
                      <Lock className="w-3 h-3" />
                      Imutável
                    </span>
                  </div>
                </div>
              </div>

              <p className="text-[10px] text-slate-400">
                * A tua afiliação territorial (distrito e cidade) é definitiva e intransferível para garantir a integridade dos rankings nacionais e regionais.
              </p>

              {/* Seletor de Avatar Ativo */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold text-slate-300">
                    Escolher Avatar Ativo
                  </label>
                  <Link
                    href="/loja"
                    className="text-[11px] font-bold text-cyan-400 hover:text-cyan-300 transition-colors flex items-center gap-1"
                  >
                    <ShoppingBag className="w-3 h-3" /> Obter Mais na Loja
                  </Link>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 max-h-56 overflow-y-auto p-2.5 bg-slate-900/60 rounded-2xl border border-slate-800">
                  {REAL_AVATARS.map((avatarItem) => {
                    const isFree = avatarItem.id === STARTER_AVATAR_ID || avatarItem.id === DEFAULT_AVATAR_ID
                    const isOwned = isFree || inventory.avatars.includes(avatarItem.id) || unlockedItems.includes(avatarItem.id)
                    const isSelected = editAvatar === avatarItem.image || editAvatarId === avatarItem.id

                    return (
                      <div key={avatarItem.id} className="relative group">
                        <button
                          type="button"
                          disabled={!isOwned}
                          onClick={() => {
                            if (isOwned) {
                              if (avatarItem.image) setEditAvatar(avatarItem.image)
                              setEditAvatarId(avatarItem.id)
                            }
                          }}
                          className={cn(
                            'w-full relative aspect-square p-1.5 rounded-2xl border-2 flex flex-col items-center justify-between transition-all select-none',
                            isOwned
                              ? isSelected
                                ? 'border-cyan-400 bg-cyan-950/40 ring-2 ring-cyan-500/50 cursor-pointer shadow-md'
                                : 'border-slate-800 bg-slate-950/80 hover:border-slate-600 cursor-pointer'
                              : 'border-red-900/60 bg-slate-950/90 cursor-not-allowed'
                          )}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={avatarItem.image}
                            alt={avatarItem.name}
                            className={cn(
                              'w-12 h-12 rounded-xl object-cover transition-all',
                              !isOwned && 'opacity-30 grayscale'
                            )}
                            onError={(e) => {
                              e.currentTarget.src = DEFAULT_AVATAR.image
                            }}
                          />

                          <span className="text-[10px] font-bold text-slate-300 truncate w-full text-center mt-1" title={avatarItem.name}>
                            {avatarItem.name}
                          </span>

                          {/* Marcador de Seleção Ativa */}
                          {isSelected && isOwned && (
                            <div className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-cyan-400 text-slate-950 text-[10px] font-black flex items-center justify-center shadow-md">
                              ✓
                            </div>
                          )}

                          {/* Máscara e ícone de Cadeado para itens não comprados */}
                          {!isOwned && (
                            <div className="absolute inset-0 bg-black/60 rounded-xl flex flex-col items-center justify-center p-1 backdrop-blur-[0.5px]">
                              <Lock className="w-5 h-5 text-red-400 animate-pulse" />
                              <span className="text-[10px] text-red-400 font-bold uppercase mt-1">Loja</span>
                            </div>
                          )}
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Botões do Modal */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="cursor-pointer px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="cursor-pointer px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shadow-lg transition-all active:scale-95"
                >
                  {isSavingEdit ? 'A guardar...' : 'Guardar Alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: CONFIRMAÇÃO DE LOGOUT */}
      {/* ========================================================= */}
      {isLogoutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto bg-slate-950 border border-slate-800 rounded-3xl p-5 sm:p-6 landscape:p-4 shadow-2xl text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-700 text-rose-400 flex items-center justify-center mx-auto mb-4">
              <LogOut className="w-6 h-6" />
            </div>
            <h3 className="text-base font-black text-white mb-1">Terminar Sessão?</h3>
            <p className="text-xs text-slate-400 mb-6">
              Todos os teus dados de progresso e saldo estão guardados na nuvem. Poderás voltar a entrar a qualquer momento.
            </p>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => setIsLogoutModalOpen(false)}
                className="cursor-pointer px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 transition-all disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={handleLogout}
                className="cursor-pointer inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/30 transition-all disabled:opacity-50"
              >
                {isLoggingOut && <div className="h-3.5 w-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />}
                <span>{isLoggingOut ? 'A sair...' : 'Sim, Terminar Sessão'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: ZONA DE PERIGO - ELIMINAR CONTA */}
      {/* ========================================================= */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="relative w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-slate-950 border border-rose-500/40 rounded-3xl p-5 sm:p-6 landscape:p-4 shadow-2xl text-center my-4 sm:my-8">
            <div className="w-14 h-14 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/40 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-rose-500/20">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <h3 className="text-lg font-black text-white mb-2">Eliminar Conta Definitivamente?</h3>
            <div className="text-xs text-slate-300 leading-relaxed mb-5 bg-rose-950/40 border border-rose-500/30 p-3.5 rounded-xl text-left space-y-1.5">
              <p className="font-bold text-rose-300 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                Esta ação é irreversível e permanente.
              </p>
              <p className="text-[11px] text-slate-400">
                Serão apagados todos os teus dados: perfil, progresso de nível, moedas virtuais, cosméticos desbloqueados e histórico de partidas.
              </p>
            </div>

            {/* Caixa de Erro */}
            {deleteError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/20 border border-rose-500/50 text-rose-300 text-xs font-semibold text-left flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{deleteError}</span>
              </div>
            )}

            {/* Campo de Confirmação por Texto */}
            <div className="space-y-3 mb-6 text-left">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Para confirmar, escreve <span className="text-rose-400 font-mono font-black">ELIMINAR</span> abaixo:
                </label>
                <input
                  type="text"
                  value={deleteConfirmationText}
                  onChange={(e) => setDeleteConfirmationText(e.target.value)}
                  placeholder="ELIMINAR"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-rose-500 focus:ring-1 focus:ring-rose-500 text-white font-mono text-sm tracking-wider uppercase placeholder:normal-case placeholder:text-slate-600 transition-all"
                />
              </div>

              {/* Se for necessária reautenticação */}
              {needsReauth && (
                <div className="pt-2 border-t border-slate-800 space-y-3 animate-fade-in">
                  {auth.currentUser?.providerData.some((p) => p.providerId === 'google.com') ? (
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={handleReauthGoogle}
                      className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
                    >
                      <span>Reautenticar com Google</span>
                    </button>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Palavra-passe Atual:
                      </label>
                      <input
                        type="password"
                        value={deletePassword}
                        onChange={(e) => setDeletePassword(e.target.value)}
                        placeholder="A tua palavra-passe"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-rose-500 text-white text-sm transition-all"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => {
                  setIsDeleteModalOpen(false)
                  setDeleteConfirmationText('')
                  setDeletePassword('')
                  setDeleteError(null)
                  setNeedsReauth(false)
                }}
                className="cursor-pointer px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 transition-all disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isDeleting || deleteConfirmationText.trim().toUpperCase() !== 'ELIMINAR'}
                onClick={handleDeleteAccount}
                className="cursor-pointer inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/30 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isDeleting && <div className="h-3.5 w-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />}
                <span>{isDeleting ? 'A eliminar conta...' : 'Sim, Eliminar Tudo'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function PerfilPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#050706] p-4 relative">
          <div className="max-w-5xl mx-auto px-4 py-6">
            <GlobalBackButton showAlways={true} fallbackUrl="/" variant="standalone" />
          </div>
        </div>
      }
    >
      <PerfilContent />
    </Suspense>
  )
}
