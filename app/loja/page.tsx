'use client'

import React, { useState, useEffect, useRef, Suspense } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, Sparkles, User, Layers, Zap, Trophy, Globe, Check, Filter, MessageSquare, Eye, X, Coins, RotateCw, ShieldCheck, AlertTriangle, Loader2, ChevronRight } from 'lucide-react'
import { doc, updateDoc, setDoc, increment, arrayUnion, onSnapshot, serverTimestamp } from 'firebase/firestore'
import { db, auth } from '@/lib/firebase'
import { cn } from '@/lib/utils'
import { avatarShopList, type AvatarItem, type AvatarRarity, AVATAR_18_CATEGORIES } from '@/data/shopAvatars'
import {
  getAvatarById,
  getAvatarImage,
  normalizeAvatarId,
  DEFAULT_AVATAR,
  REAL_AVATARS,
} from '@/lib/avatars'
import { TITLE_SHOP_CATALOG, type TitleItem, type TitleGroup, type TitleRarity, getTitleRarityBadge } from '@/data/shopTitles'
import { shopArenas, ARENA_SHOP_CATALOG, ARENA_CATEGORIES_LIST, type ArenaItem, type ArenaRarity, type ArenaEffect, getArenaRarityBadge } from '@/data/shopArenas'
import { ArenaEffectsLayer } from '@/components/ArenaEffectsLayer'
import { StoreHeader, StoreHero, StoreGoal, StoreSectionTitle, StoreSearch, CallAidShortcut, FeaturedCollection, GoalButton, isStoreTab, formatAcordas, foldShopSearch, type StoreTab, type StoreSort, type StoreAvailability } from '@/components/shop/storefront'
import storeStyles from '@/components/shop/storefront.module.css'
import { SiteHeader } from '@/components/site-header'
import { TAUNT_PACKS } from '@/data/tauntPacks'
import { OFFICIAL_EMOTES, DEFAULT_EQUIPPED_EMOTES, getEmoteRarityBadge } from '@/src/data/emotes'
import { playEmoteSound } from '@/lib/sound-engine'
import { useEconomy } from '@/context/economy-context'
import { useAuth } from '@/components/auth-provider'
import {
  extractUserCoins,
  extractUserInventory,
  extractUserEquipped,
  parseSafeNumber,
  safeSyncLog,
} from '@/lib/economy-helpers'
import { ANIMATED_FRAMES, FRAME_ALIASES, getFrameById, type AnimatedFrame, type FrameRarity, getFrameRarityBadge } from '@/data/frames'
import { UserAvatar } from '@/components/user-avatar'
import { DEFAULT_AVATAR_ID, STARTER_AVATAR_ID } from '@/data/constants'
import { equipTitle } from '@/lib/titles-service'
import {
  DEFAULT_STARTER_TITLE_ID,
  DEFAULT_STARTER_TITLE_NAME,
  resolvePlayerEquippedTitle,
  resolveTitle,
  isTitleOwned,
  sanitizeTitleName,
} from '@/lib/titles'
import { AID_SHOP_ITEMS } from '@/lib/shop-catalog'
import { CALL_CONTACTS, isCallContact } from '@/lib/luna'
import { ContactStore } from '@/components/quiz/call-directory'
import { ArenaGamePreview } from '@/components/quiz/arena-game-preview'
import { getArenaPresentation } from '@/lib/arena-presentation'
import { getMeritArena } from '@/lib/merit-arenas'
import { MeritArenaScene } from '@/components/merit-arena-scene'
import { googlePlayBillingService, type BillingProductDisplay, type BillingPurchaseState } from '@/lib/google-play-billing'
import { GOOGLE_PLAY_PRODUCTS } from '@/config/google-play-products'

type Category = StoreTab

interface ShopItem {
  id: string
  name: string
  category: Category
  maxOwned?: number
  categoryKey?: string
  categoryTitle?: string
  group?: TitleGroup
  avatarCategory?: string
  avatarCategoryLabel?: string
  rarity?: AvatarRarity | TitleRarity | ArenaRarity | FrameRarity
  description: string
  story?: string
  accentColor?: string
  secondaryColor?: string
  price: string
  priceValue: number
  isRealMoney?: boolean
  isExclusive?: boolean
  unlockCondition?: string
  icon?: string
  image?: string
  shopImage?: string
  effect?: ArenaEffect
  badge?: string
  badgeColor?: string
  phrases?: string[]
  width?: number
  height?: number
  aspectRatio?: number
}

const getRarityBadgeColor = (rarity: AvatarRarity) => {
  switch (rarity) {
    case 'Comum':
      return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
    case 'Raro':
      return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
    case 'Épico':
      return 'bg-purple-500/20 text-purple-300 border-purple-500/40'
    case 'Lendário':
      return 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-[0_0_10px_rgba(245,158,11,0.25)]'
    case 'Mítico':
    case 'Exclusivo':
      return 'bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-[0_0_12px_rgba(244,63,94,0.35)]'
    default:
      return 'bg-slate-800 text-slate-300 border-slate-700'
  }
}

const AVATAR_SHOP_ITEMS: ShopItem[] = avatarShopList.map((av) => ({
  id: av.id,
  name: av.name,
  category: 'avatars',
  categoryKey: av.categoryKey,
  avatarCategory: av.categoryKey,
  avatarCategoryLabel: av.categoryTitle,
  rarity: av.rarity,
  description: av.description,
  price: av.price !== null ? (av.price === 0 ? 'GRÁTIS' : `${av.price.toLocaleString('pt-PT')} Moedas`) : 'POR MÉRITO',
  priceValue: av.price ?? 0,
  isExclusive: av.isExclusive,
  unlockCondition: av.unlockCondition,
  icon: av.icon,
  image: av.image ? `${av.image}?v=2` : '',
  badge: av.rarity,
  badgeColor: getRarityBadgeColor(av.rarity),
}))

const TITLE_SHOP_ITEMS: ShopItem[] = TITLE_SHOP_CATALOG.map((t) => ({
  id: t.id,
  name: t.name,
  category: 'titulos',
  categoryKey: t.categoryKey,
  group: t.group,
  avatarCategoryLabel: t.categoryTitle,
  rarity: t.rarity,
  description: t.requirement ? `Desbloqueio: ${t.requirement}` : `Título oficial exibido no teu perfil, duelos e rankings.`,
  price: t.price !== null ? (t.price === 0 ? 'GRÁTIS' : `${t.price.toLocaleString('pt-PT')} Moedas`) : 'POR MÉRITO',
  priceValue: t.price ?? 0,
  isExclusive: t.price === null,
  unlockCondition: t.requirement,
  image: '/images/shop/titulo-conquistador.jpg',
  badge: t.rarity,
  badgeColor: t.badgeColor,
}))

const ARENA_SHOP_ITEMS: ShopItem[] = shopArenas.map((a) => ({
  id: a.id,
  name: a.name,
  category: 'arenas',
  categoryKey: a.category,
  avatarCategoryLabel: a.categoryLabel,
  rarity: a.rarity,
  description: a.description,
  meaning: a.meaning,
  price: a.price !== null ? (a.price === 0 ? 'GRÁTIS' : `${a.price.toLocaleString('pt-PT')} Moedas`) : 'POR MÉRITO',
  priceValue: a.price ?? 0,
  isExclusive: a.price === null,
  unlockCondition: a.unlockCondition,
  icon: a.icon || '🏟️',
  image: a.image,
  shopImage: a.shopImage || a.image,
  gameImage: a.gameImage || a.image,
  gameBackground: a.gameBackground || a.image,
  duelBackground: a.duelBackground || a.image,
  effect: a.effect,
  badge: a.rarity,
  badgeColor: a.badgeColor,
  width: a.width,
  height: a.height,
  aspectRatio: a.aspectRatio || 1.7917,
}))

const TAUNT_SHOP_ITEMS: ShopItem[] = OFFICIAL_EMOTES.map((e) => ({
  id: e.id,
  name: e.text,
  category: 'taunts',
  categoryKey: e.category,
  rarity: e.rarity as any,
  description: `Reação oficial para duelos multiplayer 1v1 (${e.category}).`,
  price: e.price === 0 ? 'GRÁTIS' : `${e.price.toLocaleString('pt-PT')} Moedas`,
  priceValue: e.price,
  badge: e.rarity,
  badgeColor: getEmoteRarityBadge(e.rarity),
  icon: e.emoji,
  phrases: [e.text],
}))

export const FRAME_CATEGORIES_LIST = [
  { key: 'todas', title: `Todas as Molduras (${ANIMATED_FRAMES.length})`, icon: '✨' },
  { key: 'elemental', title: 'Elementais & Natureza', icon: '🔥' },
  { key: 'cosmico', title: 'Cosmo & Vazio', icon: '🌌' },
  { key: 'real', title: 'Realeza & Ouro Real', icon: '👑' },
  { key: 'lusitano', title: 'Identidade Portuguesa', icon: '🇵🇹' },
  { key: 'especial', title: 'Tecnologia & Energia', icon: '⚡' },
]

export const FRAME_RARITIES: (FrameRarity | 'todas')[] = ['todas', 'Raro', 'Épico', 'Lendário', 'Mítico']

export const FRAME_PREVIEW_AVATARS = [
  { id: 'equipped', label: 'O Teu Avatar Atual', icon: '👤', fallback: '/images/avatars/avatar_01.png' },
  { id: 'avatar_01', label: 'O Estratega', icon: '🧠', fallback: '/images/avatars/avatar_01.png' },
  { id: 'avatar_02', label: 'A Líder', icon: '👑', fallback: '/images/avatars/avatar_02.png' },
  { id: 'avatar_03', label: 'O Explorador', icon: '⛵', fallback: '/images/avatars/avatar_03.png' },
  { id: 'avatar_04', label: 'O Inovador', icon: '⚡', fallback: '/images/avatars/avatar_04.png' },
  { id: 'avatar_05', label: 'A Guardiã', icon: '🛡️', fallback: '/images/avatars/avatar_05.png' },
]

const FRAME_SHOP_ITEMS: ShopItem[] = ANIMATED_FRAMES.map((f) => ({
  id: f.id,
  name: f.name,
  category: 'molduras',
  categoryKey: f.categoryKey,
  categoryTitle: f.categoryTitle,
  rarity: f.rarity as any,
  description: f.description,
  story: f.story,
  accentColor: f.accentColor,
  secondaryColor: f.secondaryColor,
  price: f.isExclusive ? 'POR MÉRITO' : `${f.price.toLocaleString('pt-PT')} Moedas`,
  priceValue: f.price,
  isExclusive: f.isExclusive,
  unlockCondition: f.isExclusive ? f.description : undefined,
  badge: f.rarity,
  badgeColor: getFrameRarityBadge(f.rarity),
  icon: f.rarity === 'Mítico' ? '🔥' : f.rarity === 'Lendário' ? '👑' : f.rarity === 'Épico' ? '✨' : '⭐',
}))

const OTHER_SHOP_ITEMS: ShopItem[] = AID_SHOP_ITEMS.map((aid) => ({
  id: aid.id,
  name: aid.name,
  category: 'ajudas',
  description: aid.description,
  price: `${aid.priceCoins?.toLocaleString('pt-PT')} ${isCallContact(aid.id) ? 'Açordas' : 'Moedas'}`,
  priceValue: aid.priceCoins || 0,
  image: aid.asset || '',
  badge: aid.badgeText || 'Ajuda',
  badgeColor: aid.badgeColor,
  icon: aid.icon || '✨',
  maxOwned: aid.unlimitedPurchases ? undefined : aid.maxOwned || 50,
}))

const SHOP_ITEMS: ShopItem[] = [...AVATAR_SHOP_ITEMS, ...FRAME_SHOP_ITEMS, ...ARENA_SHOP_ITEMS, ...TITLE_SHOP_ITEMS, ...TAUNT_SHOP_ITEMS, ...OTHER_SHOP_ITEMS]

const AVATAR_CATEGORIES = AVATAR_18_CATEGORIES
const AVATAR_RARITIES: (AvatarRarity | 'todas')[] = ['todas', 'Comum', 'Raro', 'Épico', 'Lendário', 'Exclusivo']

const ACORDAS_CHEST_IMAGES: Record<string, string> = {
  acordas_500: '/assets/shop/acordas/acordas_500.webp',
  acordas_1200: '/assets/shop/acordas/acordas_1200.webp',
  acordas_3000: '/assets/shop/acordas/acordas_3000.webp',
  acordas_7000: '/assets/shop/acordas/acordas_7000.webp',
  acordas_15000: '/assets/shop/acordas/acordas_15000.webp',
}

function LojaContent() {
  const { coins: userBalance, formattedCoins, deductCoins, isBalancePulsing, isLoaded: walletLoaded } = useEconomy()
  const { user, authResolved } = useAuth()
  const searchParams = useSearchParams()
  const router = useRouter()
  const tabParam = searchParams.get('tab')
  const [mounted, setMounted] = useState(false)
  const [activeTab, setActiveTab] = useState<Category>(() => {
    if (isStoreTab(tabParam)) {
      return tabParam
    }
    return 'destaques'
  })

  useEffect(() => {
    if (isStoreTab(tabParam)) {
      setActiveTab(tabParam)
    } else { setActiveTab('destaques') }
  }, [tabParam])

  const [shopQuery, setShopQuery] = useState('')
  const [shopSort, setShopSort] = useState<StoreSort>('catalogo')
  const [shopAvailability, setShopAvailability] = useState<StoreAvailability>('todos')
  const [savedGoal, setSavedGoal] = useState<{ owner: string; id: string } | null>(null)
  const signedIn = Boolean(authResolved && user && !user.isAnonymous)
  const ownerId = signedIn ? user!.uid : null
  const goalId = savedGoal?.owner === ownerId ? savedGoal?.id : undefined
  useEffect(() => {
    if (!ownerId) { setSavedGoal(null); return }
    try {
      const id = localStorage.getItem('ap_shop_goal_v1:' + ownerId)
      setSavedGoal(id && SHOP_ITEMS.some(item => item.id === id && item.priceValue > 0 && !item.isExclusive) ? {owner:ownerId,id} : null)
    } catch { setSavedGoal(null) }
  }, [ownerId])

  const navigateShop = (tab: StoreTab, query = '') => {
    setActiveTab(tab)
    setShopQuery(query)
    setShopSort('catalogo')
    setShopAvailability('todos')
    if (tab !== tabParam) router.replace('/loja?tab=' + tab, { scroll: false })
  }

  const [billingProducts, setBillingProducts] = useState<BillingProductDisplay[]>(() => {
    return GOOGLE_PLAY_PRODUCTS
      .filter((p) => p.type === 'CONSUMABLE')
      .map((p) => ({
        productId: p.productId,
        name: p.name,
        subtitle: p.subtitle,
        description: p.description,
        acordas: p.acordas,
        priceString: p.referencePriceString,
        currency: 'EUR',
        popular: p.popular,
        bestValue: p.bestValue,
        badgeText: p.badgeText,
        icon: p.icon,
        isNativePrice: false,
      }))
  })
  const [isPurchasingId, setIsPurchasingId] = useState<string | null>(null)
  const [isRestoring, setIsRestoring] = useState<boolean>(false)
  const [isNativeAndroidPlatform, setIsNativeAndroidPlatform] = useState<boolean>(false)
  const [purchaseModalState, setPurchaseModalState] = useState<{
    open: boolean
    state: BillingPurchaseState
    title: string
    message: string
    acordasGranted?: number
    orderId?: string
  } | null>(null)

  useEffect(() => {
    let active = true
    setIsNativeAndroidPlatform(googlePlayBillingService.isNativeAndroid())
    googlePlayBillingService.getProductCatalog().then((prods) => {
      if (active && prods && prods.length > 0) {
        setBillingProducts(prods)
      }
    })
    return () => {
      active = false
    }
  }, [])

  const handleBuyCoinPack = async (prod: BillingProductDisplay) => {
    if (!user) {
      showToast('Inicia sessão para adquirires Acordas.', 'error')
      return
    }

    if (!googlePlayBillingService.isNativeAndroid()) {
      setPurchaseModalState({
        open: true,
        state: 'ERROR',
        title: 'Disponível na App Android',
        message: `A compra de ${prod.name} (${prod.priceString}) é processada de forma oficial através do Google Play Billing na aplicação Android do Acorda Portugal. Transfere a app para realizares compras protegidas e diretas!`,
      })
      return
    }

    setIsPurchasingId(prod.productId)
    setPurchaseModalState({
      open: true,
      state: 'PURCHASING',
      title: 'A contactar Google Play',
      message: `A preparar a compra de ${prod.name}...`,
    })

    try {
      const result = await googlePlayBillingService.purchaseProduct(
        prod.productId,
        user.uid,
        (state, msg) => {
          if (state === 'PURCHASING') {
            setPurchaseModalState({
              open: true,
              state: 'PURCHASING',
              title: 'Google Play Store',
              message: msg || 'A aguardar confirmação da Google Play...',
            })
          } else if (state === 'VERIFYING') {
            setPurchaseModalState({
              open: true,
              state: 'VERIFYING',
              title: 'A Validar com o Servidor',
              message: msg || 'A verificar recibo criptográfico e a creditar Acordas...',
            })
          }
        }
      )

      if (result.success) {
        setPurchaseModalState({
          open: true,
          state: 'SUCCESS',
          title: 'Compra Concluída!',
          message: result.message || `+${result.acordasGranted.toLocaleString('pt-PT')} Acordas adicionadas com sucesso à tua conta!`,
          acordasGranted: result.acordasGranted,
          orderId: result.orderId || undefined,
        })
        showToast(`+${result.acordasGranted.toLocaleString('pt-PT')} Acordas adicionadas com sucesso!`)
      } else if (result.state === 'CANCELED') {
        setPurchaseModalState(null)
        showToast('Compra cancelada pelo utilizador.')
      } else {
        setPurchaseModalState({
          open: true,
          state: 'ERROR',
          title: 'Não foi possível concluir a compra',
          message: result.message || 'Ocorreu um erro ao processar a compra com a Google Play.',
        })
      }
    } catch (err: any) {
      setPurchaseModalState({
        open: true,
        state: 'ERROR',
        title: 'Erro de Pagamento',
        message: err?.message || 'Falha inesperada ao comunicar com o Google Play.',
      })
    } finally {
      setIsPurchasingId(null)
    }
  }

  const handleRestorePurchases = async () => {
    if (!user) {
      showToast('Inicia sessão para restaurar compras.', 'error')
      return
    }

    if (!googlePlayBillingService.isNativeAndroid()) {
      showToast('A restauração de compras Google Play só está disponível na App Android.', 'error')
      return
    }

    setIsRestoring(true)
    try {
      const res = await googlePlayBillingService.restorePurchases(user.uid)
      if (res.restoredCount > 0) {
        showToast(`Restauradas ${res.restoredCount} compras (+${res.acordasGrantedTotal.toLocaleString('pt-PT')} Acordas creditadas)!`)
      } else if (res.errors.length > 0) {
        showToast(`Aviso: ${res.errors[0]}`, 'error')
      } else {
        showToast('Nenhuma compra pendente por restaurar.')
      }
    } catch (e: any) {
      showToast(e.message || 'Erro ao restaurar compras.', 'error')
    } finally {
      setIsRestoring(false)
    }
  }
  const [avatarCategoryFilter, setAvatarCategoryFilter] = useState<string>('todos')
  const [avatarRarityFilter, setAvatarRarityFilter] = useState<AvatarRarity | 'todas'>('todas')
  const [frameCategoryFilter, setFrameCategoryFilter] = useState<string>('todas')
  const [frameRarityFilter, setFrameRarityFilter] = useState<FrameRarity | 'todas'>('todas')
  const [previewAvatarId, setPreviewAvatarId] = useState<string>('equipped')
  const [inspectingFrameItem, setInspectingFrameItem] = useState<ShopItem | null>(null)
  const [titleSubFilter, setTitleSubFilter] = useState<'todos' | 'tematico' | 'competicao' | 'exclusivo'>('todos')
  const [titleThemeCategory, setTitleThemeCategory] = useState<string>('todas')
  const [arenaCategoryFilter, setArenaCategoryFilter] = useState<string>('todos')
  const [previewArenaItem, setPreviewArenaItem] = useState<ShopItem | null>(null)
  const [equippedAvatar, setEquippedAvatar] = useState<string>(() => getAvatarImage(typeof window !== 'undefined' ? localStorage.getItem('user_equipped_avatar') : null))
  const [equippedFrame, setEquippedFrame] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('user_equipped_frame')
      if (stored && !getFrameById(stored)) {
        localStorage.removeItem('user_equipped_frame')
        return null
      }
      return stored
    }
    return null
  })
  const [equippedArena, setEquippedArena] = useState<string>('arena_1')
  const [equippedTitleId, setEquippedTitleId] = useState<string>(() => (typeof window !== 'undefined' ? localStorage.getItem('equipped_title_id') || DEFAULT_STARTER_TITLE_ID : DEFAULT_STARTER_TITLE_ID))
  const [equippedTitle, setEquippedTitle] = useState<string>(() => (typeof window !== 'undefined' ? localStorage.getItem('equipped_title') || DEFAULT_STARTER_TITLE_NAME : DEFAULT_STARTER_TITLE_NAME))
  const [equippedTauntId, setEquippedTauntId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('equipped_taunt_id') || 'PROV_010'
    }
    return 'PROV_010'
  })
  const [equippedEmotes, setEquippedEmotes] = useState<string[]>(['PROV_010', 'emote_ola', 'emote_boa_sorte', 'emote_vamos'])
  const [testingEmoteId, setTestingEmoteId] = useState<string | null>(null)
  const [consumables, setConsumables] = useState<Record<string, number>>({
    help5050: 0,
    freezeTime: 0,
    publicVote: 0,
    hints: 0,
    secondChance: 0,
    tripleElimination: 0,
    fastAnswer: 0,
    streakProtection: 0,
  })
  const aidPurchaseInFlight=useRef(false)
  const [buyingAid,setBuyingAid]=useState<string|null>(null)
  const [aidStatus, setAidStatus] = useState<Record<string, {
    id?: string
    name?: string
    stock: number
    maxOwned: number | null
    purchasesLast24h: number
    purchaseLimit24h: number | null
    remainingPurchases24h: number | null
    unlimitedPurchases?: boolean
    is24hLimitReached?: boolean
    isStockFull?: boolean
  }>>({})

  const fetchAidStatus = async () => {
    const targetUser = user || auth.currentUser
    if (!targetUser) return
    try {
      const idToken = await targetUser.getIdToken().catch(() => null)
      if (!idToken) return
      const res = await fetch('/api/shop/purchase', {
        headers: { Authorization: `Bearer ${idToken}` },
        cache: 'no-store',
      })
      if (res.ok) {
        const json = await res.json().catch(() => ({}))
        if (json.success && json.aids) {
          setAidStatus(json.aids)
        }
      }
    } catch (e) {
      console.warn('[SHOP_FETCH_STATUS_WARN]', e)
    }
  }

  const getAidStock = (itemId: string): number => {
    if (aidStatus[itemId]?.stock !== undefined) return aidStatus[itemId].stock
    if (isCallContact(itemId)) return 0
    if (itemId === 'AID_002' || itemId === 'aid_50_50' || itemId === 'ajuda_5050' || itemId === 'consumable_50_50' || itemId === 'help5050') return consumables.help5050 || 0
    if (itemId === 'AID_003' || itemId === 'aid_public_vote' || itemId === 'HELP_005' || itemId === 'ajuda_publico' || itemId === 'consumable_public_vote' || itemId === 'publicVote') return consumables.publicVote || 0
    if (itemId === 'AID_004' || itemId === 'aid_freeze_time' || itemId === 'ajuda_congelar' || itemId === 'consumable_congelar_tempo' || itemId === 'freezeTime') return consumables.freezeTime || 0
    if (itemId === 'AID_001' || itemId === 'aid_hint' || itemId === 'consumable_pista' || itemId === 'pista_historica') return consumables.hints || 0
    if (itemId === 'AID_005' || itemId === 'aid_second_chance') return consumables.secondChance || (rawInventory[itemId] || 0)
    if (itemId === 'AID_006' || itemId === 'aid_triple_elimination') return consumables.tripleElimination || (rawInventory[itemId] || 0)
    if (itemId === 'AID_007' || itemId === 'aid_fast_answer') return consumables.fastAnswer || (rawInventory[itemId] || 0)
    if (itemId === 'AID_008' || itemId === 'aid_streak_protection' || itemId === 'consumable_protecao_streak') return consumables.streakProtection || 0
    return rawInventory[itemId] || 0
  }
  const [inventory, setInventory] = useState<{ avatars: string[]; frames: string[]; arenas: string[]; titles: string[]; taunts: string[] }>({
    avatars: [DEFAULT_AVATAR_ID],
    frames: ['default'],
    arenas: ['arena_1'],
    titles: [DEFAULT_STARTER_TITLE_ID],
    taunts: ['pack_basico'],
  })
  const [unlockedItems, setUnlockedItems] = useState<string[]>([
    DEFAULT_AVATAR_ID,
    'arena_1',
    DEFAULT_STARTER_TITLE_ID,
    'pack_basico',
  ])
  const [feedbackMessage, setFeedbackMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null)
  const [rawInventory, setRawInventory] = useState<Record<string, number>>({})

  useEffect(() => {
    setMounted(true)
    const syncStore = () => {
      try {
        const savedAvatar = localStorage.getItem('user_equipped_avatar')
        if (savedAvatar) setEquippedAvatar(getAvatarImage(savedAvatar))

        const savedFrame = localStorage.getItem('user_equipped_frame')
        if (savedFrame) {
          if (!getFrameById(savedFrame)) {
            localStorage.removeItem('user_equipped_frame')
            setEquippedFrame(null)
          } else {
            setEquippedFrame(savedFrame)
          }
        }
        
        const savedArena = localStorage.getItem('equipped_arena')
        if (savedArena) setEquippedArena(savedArena)

        const savedTaunt = localStorage.getItem('equipped_taunt_id')
        if (savedTaunt) setEquippedTauntId(savedTaunt)

        const savedEmotes = localStorage.getItem('equipped_emotes') || localStorage.getItem('equipped_taunts')
        if (savedEmotes) {
          try { setEquippedEmotes(JSON.parse(savedEmotes)) } catch {}
        }
        const savedTitleId = localStorage.getItem('equipped_title_id') || DEFAULT_STARTER_TITLE_ID
        const savedTitle = localStorage.getItem('equipped_title') || DEFAULT_STARTER_TITLE_NAME
        if (savedTitleId) setEquippedTitleId(savedTitleId)
        if (savedTitle) setEquippedTitle(savedTitle)
      } catch (err) {
        console.error(err)
      }
    }

    syncStore()

    window.addEventListener('avatarChanged', syncStore)
    window.addEventListener('arenaChanged', syncStore)
    window.addEventListener('titleChanged', syncStore)
    window.addEventListener('tauntsChanged', syncStore)
    window.addEventListener('emotesChanged', syncStore)
    window.addEventListener('consumables_updated', syncStore)
    window.addEventListener('consumables_updated', fetchAidStatus)
    window.addEventListener('inventory_updated', syncStore)
    window.addEventListener('balance_updated', syncStore)

    return () => {
      window.removeEventListener('avatarChanged', syncStore)
      window.removeEventListener('arenaChanged', syncStore)
      window.removeEventListener('titleChanged', syncStore)
      window.removeEventListener('tauntsChanged', syncStore)
      window.removeEventListener('emotesChanged', syncStore)
      window.removeEventListener('consumables_updated', syncStore)
      window.removeEventListener('consumables_updated', fetchAidStatus)
      window.removeEventListener('inventory_updated', syncStore)
      window.removeEventListener('balance_updated', syncStore)
    }
  }, [])

  // Subscrição Reativa em Tempo Real ao Firestore baseada no utilizador autenticado
  useEffect(() => {
    const targetUid = user?.uid || auth.currentUser?.uid
    if (!targetUid) return

    let unsubscribeSnapshot: (() => void) | undefined
    try {
      const userRef = doc(db, 'users', targetUid)
      unsubscribeSnapshot = onSnapshot(
        userRef,
        (snap) => {
          if (auth.currentUser?.uid !== targetUid) return
          if (snap.exists()) {
            const data = snap.data()
            const invData = extractUserInventory(data)
            const equippedData = extractUserEquipped(data)

            safeSyncLog('SHOP_SNAPSHOT', {
              uid: targetUid,
              avatarsCount: invData.avatars.length,
              fromCache: snap.metadata.fromCache,
            })

            setRawInventory(invData.rawMap)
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
            setConsumables({
              help5050: invData.utilities.fiftyFifty,
              freezeTime: invData.utilities.freezeTime,
              publicVote: invData.utilities.publicVote,
              hints:
                parseSafeNumber(data.consumables?.hints) ??
                parseSafeNumber(invData.rawMap.consumable_pista) ??
                0,
              streakProtection:
                parseSafeNumber(data.consumables?.streakProtection) ??
                parseSafeNumber(invData.rawMap.consumable_protecao_streak) ??
                0,
              secondChance:
                parseSafeNumber(data.consumables?.secondChance) ??
                parseSafeNumber(invData.rawMap.aid_second_chance) ??
                0,
              tripleElimination:
                parseSafeNumber(data.consumables?.tripleElimination) ??
                parseSafeNumber(invData.rawMap.aid_triple_elimination) ??
                0,
              fastAnswer:
                parseSafeNumber(data.consumables?.fastAnswer) ??
                parseSafeNumber(invData.rawMap.aid_fast_answer) ??
                0,
            })

            if (equippedData.avatarImage && !equippedData.avatarImage.includes('moldura')) {
              setEquippedAvatar(equippedData.avatarImage)
            }
            if (equippedData.frameId) {
              if (getFrameById(equippedData.frameId)) {
                setEquippedFrame(equippedData.frameId)
              } else {
                setEquippedFrame(null)
                if (typeof window !== 'undefined') {
                  localStorage.removeItem('user_equipped_frame')
                }
              }
            }
            if (equippedData.arenaId) {
              setEquippedArena(equippedData.arenaId)
            }
            if (equippedData.titleId) {
              setEquippedTitleId(equippedData.titleId)
              setEquippedTitle(equippedData.titleName)
            }
            if (data.equippedTauntId || data.equipped?.taunt) {
              setEquippedTauntId(data.equippedTauntId || data.equipped?.taunt)
            }
            if (Array.isArray(data.equippedEmotes || data.equipped?.emotes || data.equipped?.taunts)) {
              setEquippedEmotes(data.equippedEmotes || data.equipped?.emotes || data.equipped?.taunts)
            }
          }
        },
        (err) => {
          console.warn('[SHOP] Aviso transitório no snapshot do utilizador:', err)
        },
      )
    } catch (e) {
      console.error('[SHOP] Erro ao subscrever snapshot da loja:', e)
    }

    void fetchAidStatus()

    return () => {
      if (unsubscribeSnapshot) unsubscribeSnapshot()
    }
  }, [user?.uid])

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setFeedbackMessage({ text, type })
    setTimeout(() => setFeedbackMessage(null), type === 'error' ? 8000 : 3500)
  }

  const formatPurchaseErrorMessage = (json: any, resStatus?: number): string => {
    const reqId = json?.requestId || 'N/A'
    const code =
      json?.error?.code ||
      (typeof json?.code === 'string' ? json.code : '') ||
      (resStatus === 401
        ? 'UNAUTHORIZED'
        : resStatus === 403
          ? 'FORBIDDEN'
          : resStatus === 404
            ? 'PRODUCT_NOT_FOUND'
            : resStatus === 409
              ? 'CONFLICT'
              : resStatus === 503
                ? 'FIRESTORE_SERVICE_UNAVAILABLE'
                : 'PURCHASE_FAILED')

    const msg =
      json?.error?.message ||
      (typeof json?.error === 'string' ? json.error : '') ||
      (typeof json?.message === 'string' ? json.message : 'Erro ao processar compra no servidor.')

    const httpText = resStatus ? ` | HTTP: ${resStatus}` : ''

    return `[${code}] ${msg}${httpText} | Req: ${reqId}`
  }

  const isItemUnlocked = (item: ShopItem) => {
    if (item.category === 'ajudas') return false
    if (item.id === 'exclusivo_fundador' || item.id === 'tit_excl_fundador' || item.id === 'arena_excl_fundadores' || item.name === 'Fundador') {
      const isFounder = Boolean(localStorage.getItem('user_is_founder') === 'true')
      if (isFounder) return true
    }
    if (item.category === 'molduras') {
      const ownedDirectly =
        item.id === 'default' ||
        unlockedItems.includes(item.id) ||
        inventory.frames.includes(item.id) ||
        Boolean((inventory as any)?.unlockedFrames?.includes(item.id))

      if (ownedDirectly) return true

      const ownedViaAlias =
        inventory.frames.some((fId) => FRAME_ALIASES[fId] === item.id) ||
        unlockedItems.some((fId) => FRAME_ALIASES[fId] === item.id) ||
        Boolean((inventory as any)?.unlockedFrames?.some((fId: string) => FRAME_ALIASES[fId] === item.id))

      return ownedViaAlias
    }
    if (item.category === 'avatars') {
      const isFree = item.id === DEFAULT_AVATAR_ID || item.id === STARTER_AVATAR_ID
      return isFree || inventory.avatars.includes(item.id) || unlockedItems.includes(item.id)
    }
    if (item.category === 'arenas') {
      const isDefault = item.id === 'arena_1'
      return isDefault || inventory.arenas.includes(item.id) || unlockedItems.includes(item.id)
    }
    if (item.category === 'titulos') {
      return isTitleOwned(inventory.titles, item.id) || unlockedItems.includes(item.id)
    }
    if (item.category === 'taunts') {
      return (
        item.id === 'pack_basico' ||
        inventory.taunts?.includes(item.id) ||
        unlockedItems.includes(item.id) ||
        (inventory as any)?.unlockedTaunts?.includes(item.id)
      )
    }
    return unlockedItems.includes(item.id)
  }

  const isItemEquipped = (item: ShopItem) => {
    if (item.category === 'ajudas') return false
    if (item.category === 'molduras') {
      return equippedFrame === item.id || (equippedFrame ? FRAME_ALIASES[equippedFrame] === item.id : false)
    }
    if (item.category === 'taunts') {
      if (equippedTauntId && equippedTauntId === item.id) return true
      const active = (equippedEmotes && equippedEmotes.length > 0)
        ? equippedEmotes
        : ['PROV_010', 'emote_ola', 'emote_boa_sorte', 'emote_vamos']
      return active.includes(item.id)
    }
    if (item.category === 'avatars') return equippedAvatar === item.image || normalizeAvatarId(equippedAvatar) === normalizeAvatarId(item.id)
    if (item.category === 'arenas') return equippedArena === item.id
    if (item.category === 'titulos') {
      const resolvedTarget = resolveTitle(item.id)
      const targetCanonicalId = resolvedTarget ? resolvedTarget.id : item.id
      const targetClean = sanitizeTitleName(item.name).toLowerCase()
      const equippedClean = sanitizeTitleName(equippedTitle).toLowerCase()

      return (
        equippedTitleId === targetCanonicalId ||
        equippedTitleId === item.id ||
        equippedClean === targetClean ||
        equippedTitle === item.name ||
        resolveTitle(equippedTitleId)?.id === targetCanonicalId
      )
    }
    return false
  }

  const handleAction = async (item: ShopItem) => {
    // 0. ITENS EXCLUSIVOS POR MÉRITO
    if (item.isExclusive) {
      const unlocked = isItemUnlocked(item)
      if (!unlocked) {
        showToast(`Item exclusivo por mérito: ${item.unlockCondition}`, 'error')
        return
      }
      if (item.category === 'titulos') {
        const cleanName = sanitizeTitleName(item.name)
        setEquippedTitleId(item.id)
        setEquippedTitle(cleanName)
        if (auth.currentUser) {
          const res = await equipTitle(auth.currentUser.uid, item.id)
          if (res.success) {
            showToast(res.message)
          } else {
            showToast(res.message, 'error')
          }
        } else {
          showToast(`Título exclusivo "${cleanName}" ativado com sucesso!`)
        }
        return
      }
      if (item.category === 'arenas') {
        setEquippedArena(item.id)
        localStorage.setItem('equipped_arena', item.id)
        if (item.image) localStorage.setItem('equipped_arena_image', item.image)
        if (auth.currentUser) {
          try {
            await setDoc(doc(db, 'users', auth.currentUser.uid), {
              equippedArena: item.id,
              'equipped.arena': item.id,
              'equipped.arenaId': item.id,
              updatedAt: serverTimestamp(),
            }, { merge: true })
          } catch (e) {
            console.error(e)
          }
        }
        window.dispatchEvent(new Event('arenaChanged'))
        window.dispatchEvent(new Event('inventory_updated'))
        showToast(`Arena exclusiva "${item.name}" equipada no jogo!`)
        return
      }
      if (item.category === 'avatars' && item.image) {
        setEquippedAvatar(item.image)
        localStorage.setItem('user_equipped_avatar', item.image)
        localStorage.setItem('user_equipped_avatar_id', item.id)
        localStorage.setItem('equipped_avatar_id', item.id)
        if (auth.currentUser) {
          try {
            await setDoc(doc(db, 'users', auth.currentUser.uid), {
              equippedAvatar: item.id,
              avatarId: item.id,
              'equipped.avatar': item.image,
              'equipped.avatarId': item.id,
              avatar: item.image,
              photoURL: item.image,
              updatedAt: serverTimestamp(),
            }, { merge: true })
            await setDoc(doc(db, 'publicProfiles', auth.currentUser.uid), {
              photoURL: item.image,
              avatar: item.image,
              avatarId: item.id,
              equippedAvatar: item.id,
              'equipped.avatar': item.image,
              updatedAt: serverTimestamp(),
            }, { merge: true })
          } catch (e) {
            console.error(e)
          }
        }
        window.dispatchEvent(new Event('avatarChanged'))
        window.dispatchEvent(new Event('inventory_updated'))
        showToast(`Avatar exclusivo "${item.name}" equipado com sucesso!`)
        return
      }
      if (item.category === 'molduras') {
        localStorage.setItem('user_equipped_frame', item.id)
        if (auth.currentUser) {
          try {
            await setDoc(doc(db, 'users', auth.currentUser.uid), {
              equippedFrame: item.id,
              'equipped.frameId': item.id,
              updatedAt: serverTimestamp(),
            }, { merge: true })
            await setDoc(doc(db, 'publicProfiles', auth.currentUser.uid), {
              equippedFrame: item.id,
              'equipped.frameId': item.id,
              updatedAt: serverTimestamp(),
            }, { merge: true })
          } catch (e) {
            console.error(e)
          }
        }
        window.dispatchEvent(new Event('frameChanged'))
        window.dispatchEvent(new Event('inventory_updated'))
        showToast(`Moldura exclusiva "${item.name}" equipada com sucesso!`)
        return
      }
      return
    }
    // 1. CONSUMÍVEIS (SEMPRE COMPRA VIA SERVIDOR /api/shop/purchase)
    if (item.category === 'ajudas') {
      if (!auth.currentUser) {
        showToast('Precisas de iniciar sessão para comprar.', 'error')
        return
      }

      if (userBalance < item.priceValue) {
        showToast(`Saldo insuficiente. Precisas de ${item.priceValue.toLocaleString('pt-PT')} Moedas e tens ${userBalance.toLocaleString('pt-PT')} Moedas.`, 'error')
        return
      }

      const currentAidStock = getAidStock(item.id)
      const st = aidStatus[item.id]
      const maxLimit = st?.maxOwned || item.maxOwned || 50
      if (!isCallContact(item.id) && currentAidStock >= maxLimit) {
        showToast(`Inventário cheio para «${item.name}». Já possuis ${currentAidStock} unidades (limite: ${maxLimit} un.).`, 'error')
        return
      }
      if (!isCallContact(item.id) && st && st.remainingPurchases24h !== null && st.remainingPurchases24h <= 0) {
        showToast(`Limite de ${st.purchaseLimit24h} compras desta ajuda nas últimas 24 horas atingido.`, 'error')
        return
      }

      if(aidPurchaseInFlight.current)return
      aidPurchaseInFlight.current=true;setBuyingAid(item.id)
      try {
        const purchaseUser = auth.currentUser
        const idToken = await purchaseUser?.getIdToken().catch(() => null)
        if (!idToken || !purchaseUser || auth.currentUser?.uid !== purchaseUser.uid) {
          showToast('Sessão expirada. Inicia sessão novamente.', 'error')
          return
        }

        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        }

        const idempotencyKey =
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `pur_${Date.now()}_${Math.random().toString(36).slice(2)}`

        const res = await fetch('/api/shop/purchase', {
          method: 'POST',
          headers,
          cache: 'no-store',
          body: JSON.stringify({
            productId: item.id,
            itemId: item.id,
            expectedPriceCoins: item.priceValue,
            idempotencyKey,
          }),
        })

        const json = await res.json().catch(() => ({}))
        if (auth.currentUser?.uid !== purchaseUser.uid) return
        if (!json.success && !json.ok) {
          const errMsg = formatPurchaseErrorMessage(json, res.status)
          showToast(errMsg, 'error')
          fetchAidStatus()
          return
        }

        // Sincronizar saldo imediatamente
        if (typeof json.remainingCoins === 'number') {
          window.dispatchEvent(new CustomEvent('balance_updated', { detail: { uid: purchaseUser.uid } }))
        }

        // Atualizar estado da ajuda no client com a resposta do servidor
        if (json.stock !== undefined) {
          setAidStatus((prev) => ({
            ...prev,
            [item.id]: {
              id: item.id,
              name: item.name,
              stock: json.stock,
              maxOwned: isCallContact(item.id) ? null : json.maxOwned || maxLimit,
              unlimitedPurchases: isCallContact(item.id),
              purchasesLast24h: json.purchasesLast24h,
              purchaseLimit24h: json.purchaseLimit24h,
              remainingPurchases24h: json.remainingPurchases24h,
              is24hLimitReached: !isCallContact(item.id) && json.remainingPurchases24h === 0,
              isStockFull: !isCallContact(item.id) && json.stock >= (json.maxOwned || maxLimit),
            },
          }))
        }

        fetchAidStatus()
        window.dispatchEvent(new Event('consumables_updated'))
        window.dispatchEvent(new Event('inventory_updated'))

        showToast(json.message || `«${item.name}» adquirida com sucesso!`)
        return
      } catch (e: any) {
        showToast(e.message || 'Erro de comunicação ao comprar.', 'error')
        return
      } finally { aidPurchaseInFlight.current=false;setBuyingAid(null) }
    }

    // 2. COSMÉTICOS (EQUIPAR SE DESBLOQUEADO, COMPRAR SE NÃO)
    const unlocked = isItemUnlocked(item)

    if (unlocked) {
      // EQUIPAR
      if (item.category === 'avatars') {
        const canonicalImg = getAvatarImage(item.image || item.id)
        const canonicalId = normalizeAvatarId(item.id)
        setEquippedAvatar(canonicalImg)
        localStorage.setItem('user_equipped_avatar', canonicalImg)
        localStorage.setItem('user_equipped_avatar_id', canonicalId)
        localStorage.setItem('equipped_avatar_id', canonicalId)
        if (auth.currentUser) {
          try {
            await updateDoc(doc(db, 'users', auth.currentUser.uid), {
              equippedAvatar: canonicalId,
              avatarId: canonicalId,
              'equipped.avatar': canonicalImg,
              'equipped.avatarId': canonicalId,
              avatar: canonicalImg,
              photoURL: canonicalImg,
            })
            await setDoc(doc(db, 'publicProfiles', auth.currentUser.uid), {
              photoURL: canonicalImg,
              avatar: canonicalImg,
              avatarId: canonicalId,
              'equipped.avatar': canonicalImg,
              equippedAvatar: canonicalId,
            }, { merge: true })
          } catch (e) {
            console.error(e)
          }
        }
        window.dispatchEvent(new Event('avatarChanged'))
        window.dispatchEvent(new Event('inventory_updated'))
        window.dispatchEvent(new Event('storage'))
        showToast(`Avatar "${item.name}" equipado com sucesso!`)
      } else if (item.category === 'arenas') {
        setEquippedArena(item.id)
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
        setEquippedTitle(cleanName)
        if (auth.currentUser) {
          const res = await equipTitle(auth.currentUser.uid, item.id)
          if (res.success) {
            showToast(res.message)
          } else {
            showToast(res.message, 'error')
          }
        } else {
          showToast(`Título "${cleanName}" ativado no perfil!`)
        }
      } else if (item.category === 'molduras') {
        if (equippedFrame === item.id) {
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
      } else if (item.category === 'taunts') {
        let currentEquipped = [...equippedEmotes]
        if (currentEquipped.includes(item.id)) {
          if (currentEquipped.length <= 1) {
            showToast('Precisas de manter pelo menos 1 provocação equipada!', 'error')
            return
          }
          currentEquipped = currentEquipped.filter((id) => id !== item.id)
          if (equippedTauntId === item.id) {
            const nextId = currentEquipped[0] || ''
            setEquippedTauntId(nextId)
            localStorage.setItem('equipped_taunt_id', nextId)
          }
          showToast(`Provocação "${item.name}" desequipada dos 4 atalhos!`)
        } else {
          setEquippedTauntId(item.id)
          localStorage.setItem('equipped_taunt_id', item.id)
          if (currentEquipped.length >= 4) {
            currentEquipped = [item.id, currentEquipped[0], currentEquipped[1], currentEquipped[2]]
          } else {
            currentEquipped = [item.id, ...currentEquipped]
          }
          showToast(`Provocação "${item.name}" equipada com sucesso!`)
        }
        playEmoteSound(item.name)
        setEquippedEmotes(currentEquipped)
        localStorage.setItem('equipped_emotes', JSON.stringify(currentEquipped))
        localStorage.setItem('equipped_taunts', JSON.stringify(currentEquipped))
        if (auth.currentUser) {
          try {
            updateDoc(doc(db, 'users', auth.currentUser.uid), {
              equippedTauntId: item.id,
              'equipped.taunt': item.id,
              equippedEmotes: currentEquipped,
              'equipped.emotes': currentEquipped,
              equippedTaunts: currentEquipped,
              'equipped.taunts': currentEquipped,
            }).catch(() => {})
          } catch {}
        }
        window.dispatchEvent(new Event('emotesChanged'))
        window.dispatchEvent(new Event('tauntsChanged'))
        window.dispatchEvent(new Event('inventory_updated'))
      }

      window.dispatchEvent(new Event('inventory_updated'))
    } else {
      // COMPRAR COSMÉTICO (VIA SERVIDOR COM TRANSAÇÃO ATÓMICA)
      if (item.isRealMoney) {
        showToast(`Acesso antecipado em breve!`)
        return
      }

      if (!auth.currentUser) {
        showToast('Inicia sessão para adquirires cosméticos na loja.', 'error')
        return
      }

      if (item.priceValue > 0 && userBalance < item.priceValue) {
        showToast('Saldo de Moedas insuficiente!', 'error')
        return
      }

      try {
        const purchaseUser = auth.currentUser
        const idToken = await purchaseUser?.getIdToken().catch(() => null)
        if (!idToken || !purchaseUser || auth.currentUser?.uid !== purchaseUser.uid) {
          showToast('Sessão expirada. Inicia sessão novamente.', 'error')
          return
        }
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        }

        const idempotencyKey =
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `pur_${Date.now()}_${Math.random().toString(36).slice(2)}`

        const res = await fetch('/api/shop/purchase', {
          method: 'POST',
          headers,
          cache: 'no-store',
          body: JSON.stringify({
            productId: item.id,
            itemId: item.id,
            idempotencyKey,
          }),
        })

        const json = await res.json().catch(() => ({}))
        if (auth.currentUser?.uid !== purchaseUser.uid) return
        if (!json.success && !json.ok) {
          const errMsg = formatPurchaseErrorMessage(json, res.status)
          showToast(errMsg, 'error')
          return
        }

        // Sincronizar saldo imediatamente
        if (typeof json.remainingCoins === 'number') {
          window.dispatchEvent(new CustomEvent('balance_updated', { detail: { uid: purchaseUser.uid } }))
        }
      } catch (e: any) {
        showToast(e.message || 'Erro de rede ao comprar cosmético.', 'error')
        return
      }

      // Atualizar Inventário Local e Estado Reativo
      let updatedInv = { ...inventory }

      if (item.category === 'avatars') {
        updatedInv.avatars = Array.from(new Set([...updatedInv.avatars, item.id]))
      } else if (item.category === 'molduras') {
        updatedInv.frames = Array.from(new Set([...(updatedInv.frames || []), item.id]))
      } else if (item.category === 'arenas') {
        updatedInv.arenas = Array.from(new Set([...updatedInv.arenas, item.id]))
      } else if (item.category === 'titulos') {
        updatedInv.titles = Array.from(new Set([...updatedInv.titles, item.id]))
      } else if (item.category === 'taunts') {
        const localTaunts = Array.from(new Set([...JSON.parse(localStorage.getItem('user_inventory_taunts') || localStorage.getItem('user_inventory_emotes') || '[]'), item.id]))
        localStorage.setItem('user_inventory_taunts', JSON.stringify(localTaunts))
        localStorage.setItem('user_inventory_emotes', JSON.stringify(localTaunts))
        setEquippedTauntId(item.id)
        localStorage.setItem('equipped_taunt_id', item.id)
        let newEquipped = [item.id, ...equippedEmotes.filter((id) => id !== item.id)].slice(0, 4)
        setEquippedEmotes(newEquipped)
        localStorage.setItem('equipped_emotes', JSON.stringify(newEquipped))
        localStorage.setItem('equipped_taunts', JSON.stringify(newEquipped))
      }

      setInventory(updatedInv)
      localStorage.setItem('user_inventory', JSON.stringify(updatedInv))

      const updatedUnlocked = Array.from(new Set([...unlockedItems, item.id]))
      setUnlockedItems(updatedUnlocked)
      localStorage.setItem('user_unlocked_items', JSON.stringify(updatedUnlocked))

      // Auto-equipar após compra
      if (item.category === 'avatars' && item.image) {
        setEquippedAvatar(item.image)
        localStorage.setItem('user_equipped_avatar', item.image)
        window.dispatchEvent(new Event('avatarChanged'))
      } else if (item.category === 'molduras') {
        setEquippedFrame(item.id)
        localStorage.setItem('user_equipped_frame', item.id)
        window.dispatchEvent(new Event('frameChanged'))
      } else if (item.category === 'arenas') {
        setEquippedArena(item.id)
        localStorage.setItem('equipped_arena', item.id)
        if (item.image) localStorage.setItem('equipped_arena_image', item.image)
        window.dispatchEvent(new Event('arenaChanged'))
      } else if (item.category === 'titulos') {
        const cleanName = sanitizeTitleName(item.name)
        setEquippedTitleId(item.id)
        setEquippedTitle(cleanName)
        localStorage.setItem('equipped_title_id', item.id)
        localStorage.setItem('equipped_title', cleanName)
        localStorage.setItem('user_equipped_title', cleanName)
        window.dispatchEvent(new Event('titleChanged'))
      } else if (item.category === 'taunts') {
        setEquippedTauntId(item.id)
        localStorage.setItem('equipped_taunt_id', item.id)
        window.dispatchEvent(new Event('tauntsChanged'))
        window.dispatchEvent(new Event('emotesChanged'))
      }

      if (auth.currentUser) {
        try {
          const updatePayload: any = {}
          if (item.category === 'avatars') {
            updatePayload.equippedAvatar = item.id
            updatePayload['equipped.avatar'] = item.image || item.id
            updatePayload.avatar = item.image || item.id
          } else if (item.category === 'molduras') {
            updatePayload.equippedFrame = item.id
            updatePayload['equipped.frameId'] = item.id
          } else if (item.category === 'arenas') {
            updatePayload.equippedArena = item.id
            updatePayload['equipped.arena'] = item.id
          } else if (item.category === 'titulos') {
            const cleanName = sanitizeTitleName(item.name)
            updatePayload.equippedTitleId = item.id
            updatePayload.equippedTitle = cleanName
            updatePayload.title = cleanName
            updatePayload['equipped.title'] = item.id
            updatePayload['equipped.titleId'] = item.id
            updatePayload['equipped.titleName'] = cleanName
          } else if (item.category === 'taunts') {
            updatePayload.equippedTauntId = item.id
            updatePayload['equipped.taunt'] = item.id
            const newEm = [item.id, ...equippedEmotes.filter((id) => id !== item.id)].slice(0, 4)
            updatePayload.equippedEmotes = newEm
            updatePayload['equipped.emotes'] = newEm
            updatePayload['equipped.taunts'] = newEm
          }
          await updateDoc(doc(db, 'users', auth.currentUser.uid), updatePayload)
          if (item.category === 'molduras') {
            await setDoc(doc(db, 'publicProfiles', auth.currentUser.uid), {
              equippedFrame: item.id,
              'equipped.frameId': item.id,
            }, { merge: true })
          } else if (item.category === 'titulos') {
            const cleanName = sanitizeTitleName(item.name)
            await setDoc(doc(db, 'publicProfiles', auth.currentUser.uid), {
              equippedTitleId: item.id,
              equippedTitle: cleanName,
              title: cleanName,
              updatedAt: serverTimestamp(),
            }, { merge: true })
          }
        } catch (e) {
          console.error(e)
        }
      }

      window.dispatchEvent(new Event('inventory_updated'))
      window.dispatchEvent(new Event('balance_updated'))
      showToast(`Sucesso! Adquiriste ${item.name}!`)
    }
  }

  if (!mounted) return <div className="min-h-screen bg-transparent" />

  const eligibleGoal = (item: ShopItem) => item.priceValue > 0 && !item.isExclusive
  const selectedGoal = SHOP_ITEMS.find(item => item.id === goalId && eligibleGoal(item)) || null
  function selectGoal(id: string) {
    const item = SHOP_ITEMS.find(product => product.id === id)
    if (!item || !eligibleGoal(item)) return
    if (!ownerId) { showToast('Inicia sessão para guardares o teu objetivo.', 'error'); return }
    const next = goalId === id ? null : id
    try {
      if (next) localStorage.setItem('ap_shop_goal_v1:' + ownerId, next)
      else localStorage.removeItem('ap_shop_goal_v1:' + ownerId)
      setSavedGoal(next ? { owner: ownerId, id: next } : null)
      showToast(next ? 'Objetivo guardado. Consulta-o nos Destaques.' : 'Objetivo removido.')
    } catch {
      showToast('Não foi possível guardar a preferência neste dispositivo.', 'error')
    }
  }
  const openProduct = (item: ShopItem) => {
    if (isCallContact(item.id)) navigateShop('contactos', CALL_CONTACTS.find(c=>c.id===item.id)?.name || '')
    else if (item.category === 'ajudas') navigateShop('ajudas')
    else {
      setAvatarCategoryFilter('todos')
      setAvatarRarityFilter('todas')
      setFrameCategoryFilter('todas')
      setFrameRarityFilter('todas')
      setTitleSubFilter('todos')
      setTitleThemeCategory('todas')
      setArenaCategoryFilter('todos')
      navigateShop(item.category, item.name)
    }
  }
  const filteredItems = SHOP_ITEMS.filter((item) => {
    if (['comprar_acordas','destaques','contactos','ajudas'].includes(activeTab)) return false
    if (shopQuery && !foldShopSearch([item.name,item.description,item.rarity,item.avatarCategoryLabel].filter(Boolean).join(' ')).includes(foldShopSearch(shopQuery))) return false
    const owned = isItemUnlocked(item)
    if (shopAvailability === 'por-adquirir' && owned) return false
    if (shopAvailability === 'acessivel' && !owned && (item.isExclusive || (!signedIn && item.priceValue>0) || item.priceValue>userBalance)) return false
    if (activeTab === 'todos') return true
    if (activeTab === 'avatars') {
      if (item.category !== 'avatars') return false
      if (avatarCategoryFilter !== 'todos' && item.categoryKey !== avatarCategoryFilter) return false
      if (avatarRarityFilter !== 'todas' && item.rarity !== avatarRarityFilter) return false
      return true
    }
    if (activeTab === 'molduras') {
      if (item.category !== 'molduras') return false
      if (frameCategoryFilter !== 'todas' && item.categoryKey !== frameCategoryFilter) return false
      if (frameRarityFilter !== 'todas' && item.rarity !== frameRarityFilter) return false
      return true
    }
    if (activeTab === 'titulos') {
      if (item.category !== 'titulos') return false
      if (titleSubFilter === 'todos') return true
      if (titleSubFilter === 'tematico') {
        if (item.group !== 'tematico') return false
        if (titleThemeCategory !== 'todas' && item.categoryKey !== titleThemeCategory) return false
        return true
      }
      if (titleSubFilter === 'competicao') {
        return ['progressao', 'competicao', 'streaks', 'precisao', 'distrito'].includes(item.group as string)
      }
      if (titleSubFilter === 'exclusivo') {
        return item.group === 'exclusivo' || item.isExclusive
      }
      return true
    }
    if (activeTab === 'arenas') {
      if (item.category !== 'arenas') return false
      if (arenaCategoryFilter === 'todos') return true
      return item.categoryKey === arenaCategoryFilter
    }
    return item.category === activeTab
  }).sort((a,b) => shopSort === 'preco-asc' ? a.priceValue-b.priceValue : shopSort === 'preco-desc' ? b.priceValue-a.priceValue : 0)

  const regularAids = OTHER_SHOP_ITEMS.filter(item => !isCallContact(item.id)).sort((a,b) => signedIn ? getAidStock(a.id)-getAidStock(b.id) : 0)
  const aidNames: Record<string,string> = {'AID_002':'50/50','AID_004':'Congelar Tempo','AID_003':'Ajuda do Público'}
  const aidBenefits: Record<string,string> = {'AID_002':'Elimina duas respostas erradas.','AID_004':'Pausa o cronómetro por 15 segundos.','AID_003':'Consulta a tendência da votação simulada.'}
  const aidCards = <div className={storeStyles.aidGrid}>{regularAids.map(item => {
    const rule = AID_SHOP_ITEMS.find(a=>a.id===item.id)!
    const status = aidStatus[item.id]
    const stock = getAidStock(item.id)
    const cap = status?.maxOwned ?? item.maxOwned ?? 50
    const qty = rule.quantity ?? 1
    const used = status?.purchasesLast24h ?? 0
    const limit = status?.purchaseLimit24h ?? rule.purchaseLimit24h ?? 3
    const limitReached = Boolean(status?.is24hLimitReached || (status?.remainingPurchases24h ?? Math.max(0,limit-used))<=0)
    const full = Boolean(status?.isStockFull || stock+qty>cap)
    const enough = userBalance >= item.priceValue
    const disabled = signedIn && (!walletLoaded || limitReached || full || !enough || buyingAid!==null)
    return <article className={storeStyles.aidCard} data-aid={item.id} key={item.id}>
      <div className={storeStyles.aidTop}><span>{qty} utilizações · Ajuda de jogo</span><GoalButton id={item.id} name={item.name} selected={goalId===item.id} onSelect={selectGoal}/></div>
      <div className={storeStyles.aidMain}><div className={storeStyles.aidArt}><img src={item.image} alt="" width={560} height={560} loading="lazy"/></div><div><h3>{aidNames[item.id] || item.name}</h3><p>{aidBenefits[item.id] || item.description}</p><small>{signedIn ? 'No inventário: '+stock+' / '+cap : 'Utilizável durante as partidas'}</small></div></div>
      <div className={storeStyles.aidBottom}><div><b><Coins size={15}/>{formatAcordas(item.priceValue)} <small>Açordas</small></b><small>{signedIn ? used+' / '+limit+' compras nas últimas 24h' : 'Preço do pack completo'}</small></div><button type="button" disabled={disabled} onClick={()=>signedIn?void handleAction(item):router.push('/entrar')}>{!signedIn?'Iniciar sessão':buyingAid===item.id?'A comprar…':!walletLoaded?'A carregar…':full?'Sem espaço':limitReached?'Limite de compras':!enough?'Saldo insuficiente':'Comprar pack'}{signedIn&&!disabled&&<ChevronRight size={14}/>}</button></div>
    </article>
  })}</div>
  const featuredArena = ARENA_SHOP_ITEMS.find(item=>item.id==='arena_solarpunk_lisboa') || ARENA_SHOP_ITEMS.find(eligibleGoal)
  const featuredFounder = OTHER_SHOP_ITEMS.find(item=>item.id==='AID_009')
  const categoryCopy: Partial<Record<StoreTab,{title:string;description:string}>> = {
    todos:{title:'Catálogo completo',description:'Encontra o próximo item e filtra pelo que procuras.'},
    avatars:{title:'Avatares',description:'Escolhe a identidade com que te apresentas nas partidas.'},
    molduras:{title:'Molduras vivas',description:'Personaliza o teu avatar com efeitos e animações.'},
    titulos:{title:'Títulos',description:'Distingue-te no perfil e nos rankings.'},
    arenas:{title:'Arenas de jogo',description:'Escolhe o palco das tuas partidas e experimenta a pré-visualização.'},
    taunts:{title:'Reações 1v1',description:'Personaliza as tuas reações durante os duelos.'},
  }

  return (
    <div className={storeStyles.shopPage} data-store-design="mercado-v2">
      <div className={storeStyles.shell}>
        {/* Feedback for shop actions, separate from the shared HUD. */}
        {feedbackMessage && <div role="status" aria-live="polite" className={storeStyles.feedback} data-type={feedbackMessage.type}>
          {feedbackMessage.type==='success'?<Check size={19}/>:<AlertTriangle size={19}/>}<span>{feedbackMessage.text}</span><button type="button" aria-label="Fechar mensagem" onClick={()=>setFeedbackMessage(null)}><X size={16}/></button>
        </div>}

        <StoreHeader tab={activeTab} navigate={navigateShop} signedIn={signedIn} authResolved={authResolved} loading={!walletLoaded} balance={userBalance}/>

        {selectedGoal && activeTab!=='destaques' && <button className={storeStyles.goalShortcut} type="button" onClick={()=>navigateShop('destaques')}><span><Check size={15}/> Objetivo guardado</span><b>{selectedGoal.name}</b><ChevronRight size={17}/></button>}

        {categoryCopy[activeTab] && <>
          <StoreSectionTitle title={categoryCopy[activeTab]!.title} description={categoryCopy[activeTab]!.description}/>
          <StoreSearch query={shopQuery} setQuery={setShopQuery} sort={shopSort} setSort={setShopSort} availability={shopAvailability} setAvailability={setShopAvailability} count={filteredItems.length}/>
        </>}

        {/* SUB-FILTROS DE AVATARES (18 CATEGORIAS + EXCLUSIVOS & 5 RARIDADES) */}
        {activeTab === 'avatars' && (
          <details className={storeStyles.filterDetails}><summary>Filtros de avatares</summary>
          <div className="w-full max-w-6xl space-y-3 mb-6 p-4 rounded-2xl bg-slate-900/70 border border-slate-800 backdrop-blur-md">
            {/* Categorias Temáticas */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1.5 scrollbar-none">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 shrink-0 mr-1 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-cyan-400" /> Categoria:
              </span>
              {AVATAR_CATEGORIES.map((cat) => {
                const isSelected = avatarCategoryFilter === cat.key
                const isExclusives = cat.key === 'exclusivos'

                return (
                  <button
                    key={cat.key}
                    onClick={() => setAvatarCategoryFilter(cat.key)}
                    className={`cursor-pointer shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      isSelected
                        ? isExclusives
                          ? 'bg-gradient-to-r from-rose-500 to-amber-500 text-white shadow-[0_0_15px_rgba(244,63,94,0.5)] font-black'
                          : 'bg-cyan-500 text-slate-950 shadow-[0_0_12px_rgba(6,182,212,0.35)] font-black'
                        : isExclusives
                        ? 'bg-rose-950/60 text-rose-300 border border-rose-500/40 hover:bg-rose-900/60'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700/60'
                    }`}
                  >
                    <span>{cat.icon}</span>
                    <span>{cat.title}</span>
                  </button>
                )
              })}
            </div>

            {/* Raridades */}
            <div className="flex items-center gap-2 overflow-x-auto pt-1.5 border-t border-slate-800/60 scrollbar-none">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 shrink-0 mr-1">
                Raridade:
              </span>
              {AVATAR_RARITIES.map((rarity) => {
                const isSelected = avatarRarityFilter === rarity
                let badgeStyle = 'bg-slate-800/50 text-slate-400 hover:bg-slate-800 hover:text-slate-200 border border-slate-700/40'

                if (isSelected) {
                  switch (rarity) {
                    case 'Comum':
                      badgeStyle = 'bg-emerald-500 text-slate-950 font-black shadow-[0_0_10px_rgba(16,185,129,0.4)]'
                      break
                    case 'Raro':
                      badgeStyle = 'bg-cyan-500 text-slate-950 font-black shadow-[0_0_10px_rgba(6,182,212,0.4)]'
                      break
                    case 'Épico':
                      badgeStyle = 'bg-purple-500 text-white font-black shadow-[0_0_10px_rgba(168,85,247,0.4)]'
                      break
                    case 'Lendário':
                      badgeStyle = 'bg-amber-500 text-slate-950 font-black shadow-[0_0_10px_rgba(245,158,11,0.4)]'
                      break
                    case 'Exclusivo':
                      badgeStyle = 'bg-rose-500 text-white font-black shadow-[0_0_12px_rgba(244,63,94,0.5)]'
                      break
                    default:
                      badgeStyle = 'bg-white text-slate-950 font-black'
                  }
                }

                return (
                  <button
                    key={rarity}
                    onClick={() => setAvatarRarityFilter(rarity)}
                    className={`cursor-pointer shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${badgeStyle}`}
                  >
                    {rarity === 'todas' ? 'Todas' : rarity}
                  </button>
                )
              })}
            </div>
          </div>
          </details>
        )}

        {/* SUB-FILTROS DE MOLDURAS VIVAS (COLEÇÃO, RARIDADE & TESTE DE AVATAR) */}
        {activeTab === 'molduras' && ANIMATED_FRAMES.length > 0 && (
          <details className={storeStyles.filterDetails}><summary>Filtros de molduras</summary>
          <div className="w-full max-w-6xl space-y-3 mb-6 p-4 rounded-2xl bg-slate-900/70 border border-purple-500/30 backdrop-blur-md shadow-[0_0_25px_rgba(168,85,247,0.15)]">
            {/* Categorias Temáticas */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1.5 scrollbar-none">
              <span className="text-[11px] font-black uppercase tracking-wider text-purple-300 shrink-0 mr-1 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-purple-400" /> Coleção:
              </span>
              {FRAME_CATEGORIES_LIST.map((cat) => {
                const isSelected = frameCategoryFilter === cat.key
                return (
                  <button
                    key={cat.key}
                    onClick={() => setFrameCategoryFilter(cat.key)}
                    className={`cursor-pointer shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-[0_0_15px_rgba(236,72,153,0.5)] font-black'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700/60'
                    }`}
                  >
                    <span>{cat.icon}</span>
                    <span>{cat.title}</span>
                  </button>
                )
              })}
            </div>

            {/* Raridades */}
            <div className="flex items-center gap-2 overflow-x-auto pt-1.5 border-t border-slate-800/60 scrollbar-none">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 shrink-0 mr-1">
                Raridade:
              </span>
              {FRAME_RARITIES.map((rarity) => {
                const isSelected = frameRarityFilter === rarity
                let badgeStyle = 'bg-slate-800/50 text-slate-400 hover:bg-slate-800 hover:text-slate-200 border border-slate-700/40'

                if (isSelected) {
                  switch (rarity) {
                    case 'Mítico':
                      badgeStyle = 'bg-gradient-to-r from-red-600 via-pink-600 to-purple-600 text-white font-black shadow-[0_0_15px_rgba(236,72,153,0.5)] animate-pulse'
                      break
                    case 'Lendário':
                      badgeStyle = 'bg-amber-500 text-slate-950 font-black shadow-[0_0_10px_rgba(245,158,11,0.4)]'
                      break
                    case 'Épico':
                      badgeStyle = 'bg-purple-500 text-white font-black shadow-[0_0_10px_rgba(168,85,247,0.4)]'
                      break
                    case 'Raro':
                      badgeStyle = 'bg-cyan-500 text-slate-950 font-black shadow-[0_0_10px_rgba(6,182,212,0.4)]'
                      break
                    default:
                      badgeStyle = 'bg-white text-slate-950 font-black'
                  }
                }

                return (
                  <button
                    key={rarity}
                    onClick={() => setFrameRarityFilter(rarity)}
                    className={`cursor-pointer shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${badgeStyle}`}
                  >
                    {rarity === 'todas' ? 'Todas as Raridades' : rarity}
                  </button>
                )
              })}
            </div>

            {/* Seletor de Avatar de Pré-Visualização */}
            <div className="flex items-center gap-2 overflow-x-auto pt-1.5 border-t border-slate-800/60 scrollbar-none">
              <span className="text-[11px] font-black uppercase tracking-wider text-purple-300 shrink-0 mr-1 flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-purple-400" /> Testar no Avatar:
              </span>
              {FRAME_PREVIEW_AVATARS.map((av) => {
                const isSelected = previewAvatarId === av.id
                return (
                  <button
                    key={av.id}
                    onClick={() => setPreviewAvatarId(av.id)}
                    className={`cursor-pointer shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-purple-500 text-white font-black shadow-[0_0_10px_rgba(168,85,247,0.4)]'
                        : 'bg-slate-800/60 text-slate-300 hover:bg-slate-700 border border-slate-700/40'
                    }`}
                  >
                    <span>{av.icon}</span>
                    <span>{av.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
          </details>
        )}

        {/* SUB-FILTROS DE TÍTULOS (TODOS, TEMÁTICAS, COMPETIÇÃO & PERFIL, EXCLUSIVOS) */}
        {activeTab === 'titulos' && (
          <details className={storeStyles.filterDetails}><summary>Filtros de títulos</summary>
          <div className="w-full max-w-6xl space-y-3 mb-6 p-4 rounded-2xl bg-slate-900/70 border border-slate-800 backdrop-blur-md">
            {/* Grupo de Títulos */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1.5 scrollbar-none">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 shrink-0 mr-1 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-yellow-400" /> Grupo:
              </span>
              {[
                { key: 'todos', label: '✨ Todos os Títulos' },
                { key: 'tematico', label: '🏛️ Categorias Temáticas (18 Temas)' },
                { key: 'competicao', label: '⚔️ Competição & Perfil' },
                { key: 'exclusivo', label: '👑 Exclusivos de Mérito' },
              ].map((filter) => {
                const isSelected = titleSubFilter === filter.key
                const isExcl = filter.key === 'exclusivo'
                return (
                  <button
                    key={filter.key}
                    onClick={() => setTitleSubFilter(filter.key as any)}
                    className={`cursor-pointer shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      isSelected
                        ? isExcl
                          ? 'bg-gradient-to-r from-rose-500 to-amber-500 text-white shadow-[0_0_15px_rgba(244,63,94,0.5)] font-black'
                          : 'bg-yellow-500 text-slate-950 shadow-[0_0_12px_rgba(234,179,8,0.4)] font-black'
                        : isExcl
                        ? 'bg-rose-950/60 text-rose-300 border border-rose-500/40 hover:bg-rose-900/60'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700/60'
                    }`}
                  >
                    <span>{filter.label}</span>
                  </button>
                )
              })}
            </div>

            {/* Se o filtro temático estiver ativo, exibir seletor das 18 categorias */}
            {titleSubFilter === 'tematico' && (
              <div className="flex items-center gap-2 overflow-x-auto pt-1.5 border-t border-slate-800/60 scrollbar-none">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 shrink-0 mr-1">
                  Tema:
                </span>
                <button
                  onClick={() => setTitleThemeCategory('todas')}
                  className={`cursor-pointer shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                    titleThemeCategory === 'todas'
                      ? 'bg-yellow-500 text-slate-950 font-black shadow-sm'
                      : 'bg-slate-800/50 text-slate-400 hover:text-slate-200 border border-slate-700/40'
                  }`}
                >
                  Todos os Temas
                </button>
                {AVATAR_18_CATEGORIES.filter((c) => c.key !== 'todos' && c.key !== 'exclusivos').map((c) => (
                  <button
                    key={c.key}
                    onClick={() => setTitleThemeCategory(c.key)}
                    className={`cursor-pointer shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 ${
                      titleThemeCategory === c.key
                        ? 'bg-yellow-500 text-slate-950 font-black shadow-sm'
                        : 'bg-slate-800/50 text-slate-400 hover:text-slate-200 border border-slate-700/40'
                    }`}
                  >
                    <span>{c.icon}</span>
                    <span>{c.title.replace(/^[^a-zA-ZÀ-ÿ0-9]+\s*/, '')}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          </details>
        )}

        {/* SUB-FILTROS DE ARENAS DE JOGO */}
        {activeTab === 'arenas' && (
          <><button type="button" className={storeStyles.meritFilter} aria-pressed={arenaCategoryFilter==='exclusivas'} onClick={()=>setArenaCategoryFilter(arenaCategoryFilter==='exclusivas'?'todos':'exclusivas')}>
            <span className={storeStyles.meritFilterIcon}><Trophy size={23}/></span><span><strong>Arenas de mérito</strong><small>19 cinemáticas vivas · exclusivas por conquista</small></span><ChevronRight size={20}/>
          </button><details className={storeStyles.filterDetails}><summary>Filtros de arenas</summary>
          <div className="w-full max-w-6xl space-y-3 mb-6 p-4 rounded-2xl bg-slate-900/70 border border-slate-800 backdrop-blur-md">
            <div className="flex items-center gap-2 overflow-x-auto pb-1.5 scrollbar-none">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 shrink-0 mr-1 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-blue-400" /> Coleção:
              </span>
              {ARENA_CATEGORIES_LIST.map((cat) => {
                const isSelected = arenaCategoryFilter === cat.key
                const isExcl = cat.key === 'escalao_5'||cat.key==='exclusivas'
                return (
                  <button
                    key={cat.key}
                    onClick={() => setArenaCategoryFilter(cat.key)}
                    className={`cursor-pointer shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      isSelected
                        ? isExcl
                          ? 'bg-gradient-to-r from-rose-500 to-amber-500 text-white shadow-[0_0_15px_rgba(244,63,94,0.5)] font-black'
                          : 'bg-blue-500 text-slate-950 shadow-[0_0_12px_rgba(59,130,246,0.4)] font-black'
                        : isExcl
                        ? 'bg-rose-950/60 text-rose-300 border border-rose-500/40 hover:bg-rose-900/60'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700/60'
                    }`}
                  >
                    <span>{cat.icon}</span>
                    <span>{cat.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
          </details></>
        )}

        {/* SECÇÃO OFICIAL COMPRAR ACORDAS (GOOGLE PLAY BILLING) */}
        {activeTab === 'comprar_acordas' ? (
          <div className="w-full max-w-6xl flex flex-col items-center animate-fade-in">
            <div className="w-full">
              <StoreSectionTitle title="Açordas" description="Moeda virtual do jogo. Também podes ganhar Açordas gratuitamente a jogar e completar missões."/>
              <div className={storeStyles.billingStatus}><ShieldCheck size={19}/><div><b>{isNativeAndroidPlatform?'Compras pela Google Play':'Disponível na aplicação Android'}</b><p>{isNativeAndroidPlatform?'Os valores apresentados vêm do catálogo da Google Play.':'Os preços na versão Web são de referência. Os pagamentos são feitos na aplicação.'}</p></div><button type="button" onClick={handleRestorePurchases} disabled={isRestoring}><RotateCw className={isRestoring?'animate-spin':''} size={15}/>{isRestoring?'A restaurar…':'Restaurar'}</button></div>
              <div className={storeStyles.coinGrid}>
                {billingProducts.map(prod => <article key={prod.productId} className={storeStyles.coinCard}>
                  <div className={storeStyles.coinArt}>
                    {ACORDAS_CHEST_IMAGES[prod.productId] ? <img src={ACORDAS_CHEST_IMAGES[prod.productId]} alt="" loading="lazy" width={512} height={512}/> : <Coins size={48}/>}
                  </div>
                  <div className={storeStyles.coinCopy}>
                    <h3>{formatAcordas(prod.acordas)} <span>Açordas</span></h3>
                    <p>{prod.name}{prod.subtitle ? ' · '+prod.subtitle : ''}</p>
                    <button type="button" onClick={()=>handleBuyCoinPack(prod)} disabled={Boolean(isPurchasingId)}>{isPurchasingId===prod.productId?<><Loader2 size={16} className="animate-spin"/> A processar…</>:<>Comprar <b>{prod.priceString}</b><ChevronRight size={16}/></>}</button>
                  </div>
                </article>)}
              </div>
            </div>

            {/* Garantia de Segurança Google Play */}
            <div className="w-full max-w-3xl mt-10 p-5 rounded-2xl bg-slate-950/60 border border-slate-800 text-center space-y-2 text-xs text-slate-400">
              <div className="flex items-center justify-center gap-2 text-emerald-400 font-bold">
                <ShieldCheck className="w-4 h-4" />
                <span>Pagamento Oficial Google Play Store</span>
              </div>
              <p>
                As moedas virtuais Acordas não têm valor monetário no mundo real e são de uso exclusivo dentro da aplicação Acorda Portugal. A entrega de produtos digitais no Android é validada de forma criptográfica através da API oficial Android Publisher v3.
              </p>
            </div>
          </div>
        ) : activeTab === 'destaques' ? (
          <section aria-label="Destaques da loja">
            <StoreHero navigate={navigateShop}/>
            <StoreGoal item={selectedGoal} balance={userBalance} ready={walletLoaded} signedIn={signedIn} owned={Boolean(selectedGoal && isItemUnlocked(selectedGoal))}
              onOpen={()=>selectedGoal&&openProduct(selectedGoal)} onClear={()=>selectedGoal&&selectGoal(selectedGoal.id)} onBrowse={()=>navigateShop('todos')}/>
            <StoreSectionTitle eyebrow="UTILIDADE EM JOGO" title="Prepara a tua partida" description={signedIn?"As ajudas com menos unidades no teu inventário aparecem primeiro.":"Packs úteis no modo clássico e nos duelos 1v1."} onMore={()=>navigateShop('ajudas')}/>
            {aidCards}
            <StoreSectionTitle eyebrow="COLEÇÕES ESPECIAIS" title="O próximo desbloqueio" description="Escolhe algo que queiras conquistar, sem pressa." onMore={()=>navigateShop('todos')} moreLabel="Explorar"/>
            <div className={storeStyles.featureGrid}>
              {featuredArena && <FeaturedCollection item={featuredArena} eyebrow="Arena de jogo" description="Personaliza o palco das tuas partidas." image={getArenaPresentation(featuredArena.image || featuredArena.shopImage).stage} onOpen={()=>openProduct(featuredArena)} selected={goalId===featuredArena.id} onSelect={selectGoal}/>}
              {featuredFounder && <FeaturedCollection item={featuredFounder} eyebrow="Linha Nacional" description="Contacto premium: todos os temas. Uma compra, uma chamada." onOpen={()=>openProduct(featuredFounder)} selected={goalId===featuredFounder.id} onSelect={selectGoal}/>}
            </div>
            <div className={storeStyles.earnBar}><Trophy size={22}/><div><b>Conquista em jogo</b><p>Joga partidas, completa missões diárias e recolhe recompensas no cofre.</p></div><Link href="/jogar?tab=missoes">Missões diárias <ChevronRight size={15}/></Link><Link href="/cofre">Cofre <ChevronRight size={15}/></Link></div>
          </section>
        ) : activeTab === 'contactos' ? (
          <div className={storeStyles.contactWrap}>
            <StoreSectionTitle title="Linha Nacional" description="Escolhe um especialista por tema e guarda as chamadas no teu inventário."/>
            <ContactStore stocks={Object.fromEntries(CALL_CONTACTS.map(c=>[c.id,getAidStock(c.id)]))} balance={userBalance} buying={buyingAid} goalId={goalId} onGoal={selectGoal} focusQuery={shopQuery} onBuy={id=>{const item=OTHER_SHOP_ITEMS.find(x=>x.id===id);if(item)void handleAction(item)}}/>
          </div>
        ) : activeTab === 'ajudas' ? (
          <section aria-label="Ajudas e utilidades">
            <StoreSectionTitle eyebrow="EQUIPAMENTO" title="O teu arsenal" description="Escolhe as ajudas que precisas para a próxima partida."/>
            <CallAidShortcut
              contactCount={CALL_CONTACTS.length}
              fromPrice={Math.min(...CALL_CONTACTS.map(contact => contact.price))}
              ownedCalls={signedIn && CALL_CONTACTS.every(contact => aidStatus[contact.id]?.stock !== undefined)
                ? CALL_CONTACTS.reduce((total, contact) => total + getAidStock(contact.id), 0)
                : undefined}
            />
            {aidCards}
            <div className={storeStyles.earnBar}><Zap size={22}/><div><b>As ajudas são consumíveis</b><p>Cada pack adiciona utilizações ao inventário. Na ajuda do telefone, cada compra dá direito a uma chamada do contacto escolhido.</p></div></div>
          </section>
        ) : activeTab === 'molduras' && ANIMATED_FRAMES.length === 0 ? (
          /* Aviso Profissional Molduras Vivas Em Breve */
          <div className="w-full max-w-2xl mx-auto my-12 p-8 sm:p-10 rounded-3xl bg-slate-900/80 border border-purple-500/30 backdrop-blur-md text-center shadow-[0_0_30px_rgba(168,85,247,0.15)] flex flex-col items-center justify-center animate-fade-in">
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
        ) : (
          /* Items Grid */
          <div className={storeStyles.catalogGrid} data-view={activeTab}>

            {filteredItems.length === 0 ? (
              <div className="col-span-full py-12 text-center rounded-2xl bg-slate-900/40 border border-slate-800 text-slate-400">
                <p className="text-sm font-medium">Nenhum item encontrado com os filtros selecionados.</p>
                <button
                  onClick={() => {
                    setAvatarCategoryFilter('todos')
                    setAvatarRarityFilter('todas')
                    setFrameCategoryFilter('todas')
                    setFrameRarityFilter('todas')
                    setTitleSubFilter('todos')
                    setTitleThemeCategory('todas')
                    setArenaCategoryFilter('todos')
                    setShopQuery('')
                    setShopAvailability('todos')
                    setShopSort('catalogo')
                  }}
                  className="mt-3 px-4 py-1.5 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-bold hover:bg-cyan-500/30 transition cursor-pointer"
                >
                  Limpar Filtros
                </button>
              </div>
            ) : (
              filteredItems.map((item) => {
                const isConsumable = item.category === 'ajudas'
                const isUnlocked = isItemUnlocked(item)
                const isEquipped = isItemEquipped(item)
                const isExclusive = item.isExclusive
                const isPremiumAid = item.id === 'AID_003'
                const merit=item.category==='arenas'?getMeritArena(item.id):undefined

                const typeLabel = isCallContact(item.id) ? 'Contacto' : item.category==='ajudas' ? 'Ajuda' : item.category==='avatars' ? 'Avatar' : item.category==='molduras' ? 'Moldura' : item.category==='titulos' ? 'Título' : item.category==='arenas' ? 'Arena' : 'Reação'
                return (
                  <article key={item.id} className={cn("group",storeStyles.catalogCard)} data-rarity={item.rarity} data-owned={isUnlocked} data-merit-card={merit?.slug}>
                    <div>
                      <div className={storeStyles.cardTop}><div className={storeStyles.cardBadges}>
                        <span className={storeStyles.cardType}>{typeLabel}</span>
                        {item.badge && !isConsumable&&<span className={storeStyles.cardRarity}>{merit?(merit.slug==='trono'?'Mítica · Jornada':'Lendária · Maestria'):item.badge}</span>}
                        {isUnlocked&&<span className={storeStyles.cardOwned}>{isEquipped?'Equipado':'Adquirido'}</span>}
                        {isConsumable&&<span className={storeStyles.cardOwned}>Tens: {getAidStock(item.id)}</span>}
                      </div>{eligibleGoal(item)&&!isUnlocked&&<GoalButton id={item.id} name={item.name} selected={goalId===item.id} onSelect={selectGoal}/>}</div>

                      {/* Image / Preview de Molduras Vivas AAA */}
                      {item.category === 'molduras' ? (
                        <div 
                          onClick={() => setInspectingFrameItem(item)}
                          className="relative aspect-square w-full rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 border border-purple-500/30 p-5 sm:p-6 flex flex-col items-center justify-center overflow-visible mb-3 shadow-inner group/frame cursor-pointer transition-all hover:border-purple-400/60"
                        >
                          {/* Palco do Avatar com Moldura Viva Viva e Efeitos Transbordantes */}
                          <div className="relative z-10 w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center transition-transform duration-300 group-hover/frame:scale-105 overflow-visible">
                            <UserAvatar
                              avatarUrl={
                                previewAvatarId === 'equipped'
                                  ? equippedAvatar
                                  : REAL_AVATARS.find((a) => a.id === previewAvatarId)?.image || equippedAvatar
                              }
                              activeFrame={item.id}
                              size="lg"
                              showBadge={false}
                            />
                          </div>

                          {/* Botão Inspecionar */}
                          <div className="absolute top-2 right-2 z-20">
                            <span className="px-2 py-0.5 rounded-lg bg-slate-900/90 hover:bg-purple-600 border border-white/10 text-white font-black text-[10px] flex items-center gap-1 shadow-md backdrop-blur-sm group-hover/frame:opacity-100 transition">
                              <Eye className="w-3 h-3 text-purple-300" /> Inspecionar
                            </span>
                          </div>

                          <span className="mt-3 text-[10px] font-black uppercase tracking-wider text-purple-300 z-10 flex items-center gap-1">
                            <span>{item.icon || '🖼️'}</span>
                            <span>{item.categoryTitle || 'Moldura'}</span>
                          </span>
                        </div>
                      ) : item.category === 'titulos' ? (
                        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-gradient-to-br from-slate-950 via-slate-900 to-black border border-slate-800 mb-3 flex flex-col items-center justify-center p-3 text-center shadow-inner group-hover:border-yellow-500/50 transition-colors">
                          <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-1.5 flex items-center gap-1">
                            <Trophy className="w-3 h-3 text-yellow-400" /> TÍTULO OFICIAL
                          </span>
                          <span className={`inline-block px-3 py-1 rounded-xl text-xs font-black uppercase tracking-wide border shadow-md ${
                            item.badgeColor || 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                          }`}>
                            « {item.name} »
                          </span>
                        </div>
                      ) : item.category === 'arenas' ? (
                        <button
                          type="button" aria-label={`Testar arena ${item.name}`}
                          onClick={() => setPreviewArenaItem(item)}
                          className={cn("relative w-full block overflow-hidden rounded-xl border border-slate-700/60 mb-3 cursor-pointer group/arena shadow-md bg-slate-950",merit&&storeStyles.meritPreview)}
                          style={{ aspectRatio: item.aspectRatio || 1.7917 }}
                        >
                          {merit?<MeritArenaScene arena={merit} paused={!!previewArenaItem}/>:<img
                            src={getArenaPresentation(item.image || item.shopImage).stage}
                            onError={e => { if (!e.currentTarget.dataset.fallback) { e.currentTarget.dataset.fallback='true'; e.currentTarget.src=item.image || item.shopImage || '' } }}
                            alt={item.name}
                            className="h-full w-full object-contain block"
                            loading="lazy"
                          />}
                          <span className={merit?storeStyles.meritTry:"absolute top-2 right-2 z-20 px-2 py-0.5 rounded-lg bg-blue-600/90 hover:bg-blue-600 text-white font-black text-[10px] flex items-center gap-1 shadow-md"}>
                            <Eye className="w-3.5 h-3.5" /> {merit?'Testar arena':'Testar'}
                          </span>
                        </button>
                      ) : item.category === 'taunts' ? (
                        <div className="relative w-full h-40 rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-purple-950/30 border border-purple-500/30 p-4 flex flex-col items-center justify-center overflow-hidden mb-3 group/emote shadow-inner">
                          {/* Animated Preview Bubble */}
                          <div className={cn(
                            "transition-all duration-300 transform",
                            testingEmoteId === item.id ? "scale-115 animate-bounce" : "scale-100"
                          )}>
                            <div className="flex items-center gap-2.5 rounded-2xl bg-slate-900/90 border border-cyan-400/50 px-4 py-2.5 shadow-[0_0_20px_rgba(6,182,212,0.35)] backdrop-blur-md">
                              <span className="text-3xl filter drop-shadow">{item.icon || '👑'}</span>
                              {item.id === 'PROV_010' ? (
                                <h3 className="taunt-title text-center text-cyan-400 font-extrabold leading-tight text-xs sm:text-sm">
                                  QUEM MANDA AQUI<br/>SOY YOO
                                </h3>
                              ) : (
                                <h3 className="taunt-title text-center text-cyan-400 font-extrabold leading-tight text-xs sm:text-sm">
                                  {item.name.replace(/^[\p{Emoji}\s]+/u, '')}
                                </h3>
                              )}
                            </div>
                          </div>

                          {/* Testar Button */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              playEmoteSound(item.name)
                              setTestingEmoteId(item.id)
                              setTimeout(() => setTestingEmoteId(null), 2500)
                            }}
                            className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 shadow-md transition-all active:scale-95 cursor-pointer z-20"
                          >
                            <Sparkles className="w-3 h-3 text-purple-200" />
                            <span>{testingEmoteId === item.id ? 'A Testar...' : 'Testar'}</span>
                          </button>
                        </div>
                      ) : (
                        <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-slate-800/80 mb-3">
                          {item.image ? (
                            <img 
                              src={item.image} 
                              alt={item.name} 
                              className={cn("h-full w-full transition-transform duration-500 group-hover:scale-105", isConsumable ? "object-contain p-2" : "object-cover")}
                              onError={(e) => {
                                if (!isConsumable) e.currentTarget.src = DEFAULT_AVATAR.image
                              }}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-600">
                              <Sparkles className="w-8 h-8" />
                            </div>
                          )}
                        </div>
                      )}

                      {/* Título com line-clamp-1 e tooltip */}
                      <div className="flex items-center justify-between mt-1 mb-0.5 min-h-[24px]">
                        <h3 
                          className="text-base font-bold text-white transition-colors"
                          title={item.name}
                        >
                          {item.name}
                        </h3>
                        {item.category === 'arenas' && !merit && (
                          <span className="text-[10px] font-bold text-slate-400 shrink-0 ml-1.5 px-1.5 py-0.5 rounded bg-slate-800/80 border border-slate-700/50">
                            {merit?'✦ 3D vivo':item.effect === 'fire' ? '🔥 Fogo' : item.effect === 'lava' ? '🌋 Lava' : item.effect === 'rain' ? '🌧️ Chuva' : item.effect === 'stars' ? '⭐ Estrelas' : item.effect === 'waves' ? '🌊 Ondas' : item.effect === 'lightning' ? '⚡ Trovões' : item.effect === 'fireworks' ? '🎆 Pirotecnia' : item.effect === 'fog' ? '🌫️ Névoa' : '✨ Partículas'}
                          </span>
                        )}
                      </div>

                      {/* Descrição com altura fixa line-clamp-2 min-h-[40px] */}
                      <p 
                        className="mt-1 text-xs text-slate-400 line-clamp-2 min-h-[40px] leading-relaxed"
                        title={item.description}
                      >
                        {item.description}
                      </p>
                      {merit&&<div className={storeStyles.meritEffect}><Sparkles size={13}/>{merit.effect}</div>}
                      {item.category === 'arenas' && !merit && (item as any).meaning && (
                        <p 
                          className="mt-1.5 text-[11px] text-amber-300/90 italic font-medium border-l-2 border-amber-500/50 pl-2 leading-snug line-clamp-1 truncate"
                          title={(item as any).meaning}
                        >
                          “{(item as any).meaning}”
                        </p>
                      )}
                    </div>

                    {/* Ação e Preço / Condição de Mérito */}
                    <div className={storeStyles.cardFooter}>
                      {isExclusive && !isUnlocked ? (
                        <div className="space-y-2">
                          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[10px] font-bold text-rose-300 flex items-center gap-1.5 leading-tight">
                            <span>{item.icon || '🏅'}</span>
                            <span className="break-words">{item.unlockCondition}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-xs font-black text-rose-400 uppercase tracking-wider">
                              POR MÉRITO
                            </span>
                            {merit?<button type="button" onClick={()=>router.push('/jornada')} className={storeStyles.meritUnlock}>🏅 Ver desafio</button>:<div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-500/40 bg-rose-500/15 text-[11px] font-black uppercase text-rose-300 shadow-sm select-none">
                              <span>🔒</span>
                              <span>Desbloquear por Desafio</span>
                            </div>}
                          </div>
                        </div>
                      ) : isConsumable ? (
                        (() => {
                          const st = aidStatus[item.id]
                          const aidStock = typeof st?.stock === 'number' ? st.stock : getAidStock(item.id)
                          const maxLimit = typeof st?.maxOwned === 'number' ? st.maxOwned : (item.maxOwned || 50)
                          const purchases24h = typeof st?.purchasesLast24h === 'number' ? st.purchasesLast24h : 0
                          const limit24h = typeof st?.purchaseLimit24h === 'number' ? st.purchaseLimit24h : 3
                          const remaining24h = typeof st?.remainingPurchases24h === 'number' ? st.remainingPurchases24h : Math.max(0, limit24h - purchases24h)

                          const is24hLimitReached = !isCallContact(item.id) && Boolean(st?.is24hLimitReached || remaining24h <= 0 || purchases24h >= limit24h)
                          const isStockFull = !isCallContact(item.id) && Boolean(st?.isStockFull || aidStock >= maxLimit)
                          const isDisabled = signedIn && (is24hLimitReached || isStockFull || buyingAid!==null || !walletLoaded || userBalance < item.priceValue)

                          return (
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex flex-col">
                                <div className="flex items-center gap-1 font-mono text-sm font-black text-amber-400">
                                  {item.priceValue > 0 && <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                  <span>{item.priceValue > 0 ? formatAcordas(item.priceValue)+' Açordas' : item.price}</span>
                                </div>
                                <span className="text-[11px] font-bold text-slate-400 mt-0.5">
                                  Tens: <strong className={isStockFull ? 'text-amber-400 font-black' : 'text-cyan-400'}>{aidStock}</strong>{!isCallContact(item.id) && <> / {maxLimit}</>}
                                </span>
                                <span className="text-[10px] font-bold text-slate-400">
                                  {isCallContact(item.id) ? <strong className="text-emerald-300">Compras ilimitadas</strong> : <>Compras últimas 24h: <strong className={is24hLimitReached ? 'text-rose-400 font-black' : 'text-amber-300'}>{purchases24h}</strong> / {limit24h}</>}
                                </span>
                              </div>

                              <button
                                type="button"
                                disabled={isDisabled}
                                onClick={() => signedIn ? handleAction(item) : router.push('/entrar')}
                                className={`rounded-xl px-3 py-2 text-xs font-black uppercase tracking-wider transition-all duration-200 active:scale-95 z-20 ${
                                  is24hLimitReached
                                    ? 'bg-rose-950/60 text-rose-400 border border-rose-800/60 cursor-not-allowed select-none shadow-none text-[10px] leading-tight text-center'
                                    : isStockFull
                                    ? 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed select-none'
                                    : 'cursor-pointer bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-[0_0_10px_rgba(245,158,11,0.3)]'
                                }`}
                              >
                                {!signedIn ? 'Iniciar sessão' : buyingAid===item.id ? 'A processar…' : is24hLimitReached
                                  ? 'Compras 24h Esgotadas'
                                  : isStockFull
                                  ? 'Inventário Cheio'
                                  : userBalance < item.priceValue ? 'Saldo insuficiente' : 'Comprar'}
                              </button>
                            </div>
                          )
                        })()
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1 font-mono text-sm font-black text-amber-400">
                            {item.priceValue > 0 && <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                            <span>{item.priceValue > 0 ? formatAcordas(item.priceValue)+' Açordas' : item.price}</span>
                          </div>

                          <button
                            type="button"
                            disabled={signedIn && !isUnlocked && item.priceValue>0 && (!walletLoaded || userBalance<item.priceValue)}
                            onClick={() => signedIn ? handleAction(item) : router.push('/entrar')}
                            className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-black uppercase tracking-wider transition-all duration-200 active:scale-95 z-20 ${
                              isEquipped
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-[0_0_15px_rgba(16,185,129,0.45)] ring-1 ring-emerald-400/50'
                                : isUnlocked
                                ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-[0_0_15px_rgba(6,182,212,0.35)]'
                                : item.price === 'GRÁTIS'
                                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                                : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-[0_0_10px_rgba(245,158,11,0.3)]'
                            }`}
                          >
                            {!signedIn ? 'Iniciar sessão' : isEquipped ? 'Equipado' : isUnlocked ? 'Equipar' : item.price === 'GRÁTIS' ? 'Ativar grátis' : !walletLoaded ? 'A carregar…' : userBalance<item.priceValue ? 'Saldo insuficiente' : 'Comprar'}
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                )
              })
            )}
          </div>
        )}

        {/* MODAL DE PRÉ-VISUALIZAÇÃO DE ARENA COM EFEITOS DINÂMICOS */}
        {previewArenaItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in">
            <div className="relative w-full max-w-3xl max-h-[92dvh] overflow-y-auto rounded-2xl border border-amber-300/40 bg-slate-950 shadow-[0_0_40px_rgba(218,170,75,0.2)]">
              <div className="flex items-center justify-between gap-2 p-3 border-b border-amber-300/30 bg-slate-950">
                <span className="text-[11px] font-black uppercase tracking-widest text-amber-200">Experimentar arena · {previewArenaItem.badge}</span>
                <button type="button" aria-label="Fechar pré-visualização" onClick={()=>setPreviewArenaItem(null)} className="p-2 rounded-full bg-white/10 border border-white/20 text-white"><X className="w-5 h-5"/></button>
              </div>
              <ArenaGamePreview key={previewArenaItem.id} path={previewArenaItem.image || previewArenaItem.shopImage} name={previewArenaItem.name}/>
              {/* Action Bar */}
              <div className="p-6 bg-slate-900 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <h3 className="text-xl font-black text-white flex items-center gap-2">
                    <span>{(previewArenaItem as any).icon || '🏛️'}</span>
                    <span>{previewArenaItem.name}</span>
                  </h3>
                  <p className="text-xs text-slate-300 mt-1">{previewArenaItem.description}</p>
                  {(previewArenaItem as any).meaning && (
                    <p className="text-xs font-bold text-amber-300 italic mt-1.5 border-l-2 border-amber-500/60 pl-2 leading-relaxed">
                      “{(previewArenaItem as any).meaning}”
                    </p>
                  )}
                  {previewArenaItem.isExclusive && !isItemUnlocked(previewArenaItem) && (
                    <p className="text-xs font-bold text-rose-400 mt-2 flex items-center gap-1">
                      <span>🔒 Requisito:</span> {previewArenaItem.unlockCondition}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto shrink-0">
                  <button
                    onClick={() => setPreviewArenaItem(null)}
                    className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-800 text-xs font-bold text-slate-300 hover:bg-slate-700 transition cursor-pointer"
                  >
                    Fechar
                  </button>

                  <button
                    onClick={() => {
                      if(getMeritArena(previewArenaItem.id)&&!isItemUnlocked(previewArenaItem)){setPreviewArenaItem(null);router.push('/jornada');return}
                      handleAction(previewArenaItem)
                      if (isItemUnlocked(previewArenaItem)) {
                        setPreviewArenaItem(null)
                      }
                    }}
                    className={`flex-1 sm:flex-none px-6 py-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
                      isItemEquipped(previewArenaItem)
                        ? 'bg-emerald-600 text-white shadow-[0_0_15px_rgba(16,185,129,0.4)]'
                        : isItemUnlocked(previewArenaItem)
                        ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-[0_0_15px_rgba(6,182,212,0.4)]'
                        : previewArenaItem.isExclusive
                        ? getMeritArena(previewArenaItem.id)?'bg-amber-500/20 border border-amber-400/50 text-amber-200':'bg-rose-500/30 border border-rose-500/50 text-rose-300 cursor-not-allowed'
                        : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-[0_0_15px_rgba(245,158,11,0.4)]'
                    }`}
                  >
                    {isItemEquipped(previewArenaItem)
                      ? 'Equipada ✓'
                      : isItemUnlocked(previewArenaItem)
                      ? 'Equipar Arena'
                      : previewArenaItem.isExclusive
                      ? getMeritArena(previewArenaItem.id)?'Ver desafio':'🔒 Bloqueada'
                      : `Comprar ${previewArenaItem.price}`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        {/* MODAL DE INSPEÇÃO E PRÉ-VISUALIZAÇÃO DE MOLDURAS VIVAS */}
        {inspectingFrameItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in">
            <div className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-purple-500/40 bg-slate-950 shadow-[0_0_50px_rgba(168,85,247,0.3)]">
              {/* Top ambient glow */}
              <div 
                className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full opacity-40 blur-3xl"
                style={{
                  background: inspectingFrameItem.accentColor
                    ? `radial-gradient(circle, ${inspectingFrameItem.accentColor} 0%, transparent 70%)`
                    : 'radial-gradient(circle, #a855f7 0%, transparent 70%)',
                }}
              />

              {/* Modal Header */}
              <div className="relative z-20 flex items-center justify-between p-5 border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md">
                <div className="flex items-center gap-2">
                  <span className={`px-3 py-1 rounded-xl text-xs font-black uppercase tracking-wider border shadow-md ${
                    inspectingFrameItem.badgeColor || 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                  }`}>
                    {inspectingFrameItem.badge} • {inspectingFrameItem.categoryTitle || 'Moldura Viva'}
                  </span>
                </div>
                
                <button
                  onClick={() => setInspectingFrameItem(null)}
                  className="p-2 rounded-xl bg-slate-800 border border-white/10 text-white hover:bg-slate-700 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Frame Visual Showcase */}
              <div className="relative z-10 flex flex-col items-center justify-center p-8 bg-gradient-to-b from-slate-900/40 via-slate-950 to-slate-950">
                <div className="w-36 h-36 flex items-center justify-center mb-6">
                  <UserAvatar
                    avatarUrl={
                      previewAvatarId === 'equipped'
                        ? equippedAvatar
                        : REAL_AVATARS.find((a) => a.id === previewAvatarId)?.image || equippedAvatar
                    }
                    activeFrame={inspectingFrameItem.id}
                    size="xl"
                    showBadge={false}
                  />
                </div>

                {/* Avatar Switcher in Modal */}
                <div className="flex items-center gap-1.5 overflow-x-auto max-w-full p-1.5 rounded-xl bg-slate-900/80 border border-slate-800 scrollbar-none mb-4">
                  <span className="text-[10px] font-bold text-slate-400 px-2 shrink-0">Avatar:</span>
                  {FRAME_PREVIEW_AVATARS.map((av) => (
                    <button
                      key={av.id}
                      onClick={() => setPreviewAvatarId(av.id)}
                      className={`cursor-pointer shrink-0 px-2 py-1 rounded-lg text-[10px] font-bold transition flex items-center gap-1 ${
                        previewAvatarId === av.id
                          ? 'bg-purple-500 text-white font-black shadow-sm'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>{av.icon}</span>
                      <span>{av.label.replace('O Teu Avatar Atual', 'Meu Avatar')}</span>
                    </button>
                  ))}
                </div>

                <h3 className="text-xl font-black text-white text-center flex items-center gap-2">
                  <span>{inspectingFrameItem.icon}</span>
                  <span>{inspectingFrameItem.name}</span>
                </h3>
                <p className="text-xs text-slate-300 text-center max-w-md mt-1.5 leading-relaxed">
                  {inspectingFrameItem.description}
                </p>
                {inspectingFrameItem.story && (
                  <p className="text-xs font-bold text-purple-300 italic text-center max-w-md mt-2 border-l-2 border-purple-500/50 pl-3 leading-relaxed">
                    “{inspectingFrameItem.story}”
                  </p>
                )}
              </div>

              {/* Modal Footer / Actions */}
              <div className="p-5 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-4">
                <div className="flex items-center gap-1.5 font-mono text-base font-black text-amber-400">
                  <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{inspectingFrameItem.price}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setInspectingFrameItem(null)}
                    className="px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-800 text-xs font-bold text-slate-300 hover:bg-slate-700 transition cursor-pointer"
                  >
                    Fechar
                  </button>

                  <button
                    onClick={() => {
                      handleAction(inspectingFrameItem)
                      if (isItemUnlocked(inspectingFrameItem)) {
                        setInspectingFrameItem(null)
                      }
                    }}
                    className={`px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer ${
                      isItemEquipped(inspectingFrameItem)
                        ? 'bg-emerald-600 text-white shadow-[0_0_15px_rgba(16,185,129,0.4)]'
                        : isItemUnlocked(inspectingFrameItem)
                        ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-[0_0_15px_rgba(6,182,212,0.4)]'
                        : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-[0_0_15px_rgba(245,158,11,0.4)]'
                    }`}
                  >
                    {isItemEquipped(inspectingFrameItem)
                      ? 'Equipada ✓'
                      : isItemUnlocked(inspectingFrameItem)
                      ? 'Equipar Moldura'
                      : `Comprar ${inspectingFrameItem.price}`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODAL DE ESTADO / FEEDBACK DE COMPRA GOOGLE PLAY */}
        {purchaseModalState?.open && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
            <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 p-6 sm:p-7 shadow-2xl space-y-5 text-center relative">
              {purchaseModalState.state !== 'PURCHASING' && purchaseModalState.state !== 'VERIFYING' && (
                <button
                  type="button"
                  onClick={() => setPurchaseModalState(null)}
                  className="cursor-pointer absolute top-4 right-4 p-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              {/* Ícone de Estado */}
              <div className="flex justify-center">
                {purchaseModalState.state === 'PURCHASING' || purchaseModalState.state === 'VERIFYING' ? (
                  <div className="w-16 h-16 rounded-3xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-[0_0_25px_rgba(245,158,11,0.3)]">
                    <Loader2 className="w-8 h-8 animate-spin" />
                  </div>
                ) : purchaseModalState.state === 'SUCCESS' ? (
                  <div className="w-16 h-16 rounded-3xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 text-3xl shadow-[0_0_30px_rgba(16,185,129,0.4)]">
                    ✓
                  </div>
                ) : purchaseModalState.state === 'CANCELED' ? (
                  <div className="w-16 h-16 rounded-3xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400 text-2xl">
                    ✕
                  </div>
                ) : (
                  <div className="w-16 h-16 rounded-3xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 text-2xl shadow-[0_0_25px_rgba(244,63,94,0.3)]">
                    <AlertTriangle className="w-8 h-8" />
                  </div>
                )}
              </div>

              {/* Título & Mensagem */}
              <div>
                <h3 className="text-xl font-black text-white">{purchaseModalState.title}</h3>
                <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
                  {purchaseModalState.message}
                </p>

                {purchaseModalState.acordasGranted ? (
                  <div className="mt-4 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 inline-flex items-center gap-2 text-amber-300 font-black text-lg">
                    <span>+{purchaseModalState.acordasGranted.toLocaleString('pt-PT')} Acordas</span>
                  </div>
                ) : null}

                {purchaseModalState.orderId && (
                  <p className="text-[10px] text-slate-500 mt-3 font-mono">
                    ID: {purchaseModalState.orderId}
                  </p>
                )}
              </div>

              {/* Botões de Ação */}
              {purchaseModalState.state !== 'PURCHASING' && purchaseModalState.state !== 'VERIFYING' && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setPurchaseModalState(null)}
                    className="w-full py-3 px-5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider transition cursor-pointer shadow-lg shadow-amber-500/20 active:scale-95"
                  >
                    Continuar
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function LojaPage() {
  return (
    <>
      <SiteHeader />
      <Suspense
        fallback={
          <div className="flex-1 min-h-0 flex items-center justify-center py-16" role="status" aria-label="A carregar loja">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-500" />
          </div>
        }
      >
        <LojaContent />
      </Suspense>
    </>
  )
}
