// Acorda Portugal — Game Data
// Base de dados local/demo do protótipo com tipos estritos.

import type { ComponentType } from 'react'
import {
  Flag,
  Landmark,
  Globe,
  Medal,
  Music,
  UtensilsCrossed,
  Clapperboard,
  Lightbulb,
  Laugh,
  FlaskConical,
  Cpu,
  Earth,
  Drama,
  Trophy,
  TrendingUp,
  Briefcase,
  Vote,
  Eye,
} from 'lucide-react'
import { PROGRESSION_LEVELS, calculateLevelProgress, type LevelTier, type LevelProgressInfo } from '@/lib/progression'
import questions from './data/questions.json'
import chaosQuestions from './data/categories/modo-maluco.json'
import { cleanQuestionPrompt } from '@/src/lib/cleanPrompt'


export * from '@/lib/categories-data'
export type { LevelTier, LevelProgressInfo }
export { PROGRESSION_LEVELS, calculateLevelProgress }

export type Tone = 'primary' | 'gold' | 'red' | 'accent'

export type Category = {
  slug: string
  name: string
  icon: ComponentType<{ className?: string }>
  tone: Tone
  description: string
  questions: string
  difficulty: 'Fácil' | 'Médio' | 'Difícil' | 'Variado'
  special?: boolean
}

export const CATEGORIES: Category[] = [
  {
    slug: 'portugal',
    name: 'Portugal',
    icon: Flag,
    tone: 'primary',
    description: 'A identidade, raízes, história, geografia e encantos de Portugal.',
    questions: '3.247',
    difficulty: 'Variado',
  },
  {
    slug: 'futebol-portugues',
    name: 'Futebol Português',
    icon: Trophy,
    tone: 'red',
    description: 'Clubes, craques, seleção das quinas, estádios e dérbis históricos.',
    questions: '1.110',
    difficulty: 'Variado',
  },
  {
    slug: 'atualidade',
    name: 'Atualidade — Portugal Agora',
    icon: TrendingUp,
    tone: 'primary',
    description: 'Factos recentes, economia, sociedade e acontecimentos nacionais.',
    questions: '750',
    difficulty: 'Médio',
  },
  {
    slug: 'portugal-politico',
    name: 'Portugal Político',
    icon: Vote,
    tone: 'gold',
    description: 'História política, constituição, instituições e eleições.',
    questions: '950',
    difficulty: 'Médio',
  },
  {
    slug: 'empresas-portuguesas',
    name: 'Empresas Portuguesas',
    icon: Briefcase,
    tone: 'primary',
    description: 'Marcas históricas, inovação, fundadores e economia lusa.',
    questions: '850',
    difficulty: 'Médio',
  },
  {
    slug: 'historia',
    name: 'História',
    icon: Landmark,
    tone: 'gold',
    description: 'Dos grandes reis e Descobrimentos às eras da antiguidade.',
    questions: '1.300',
    difficulty: 'Médio',
  },
  {
    slug: 'geografia',
    name: 'Geografia',
    icon: Globe,
    tone: 'primary',
    description: 'Capitais do mundo, rios, ilhas, serras, oceanos e fronteiras.',
    questions: '1.405',
    difficulty: 'Médio',
  },
  {
    slug: 'ciencia-tecnologia',
    name: 'Ciência e Tecnologia',
    icon: FlaskConical,
    tone: 'accent',
    description: 'Invenções, inteligência artificial, física, biologia e o espaço.',
    questions: '918',
    difficulty: 'Médio',
  },
  {
    slug: 'cultura',
    name: 'Cultura',
    icon: Drama,
    tone: 'accent',
    description: 'Artes plásticas, literatura, teatro, folclore e património.',
    questions: '1.324',
    difficulty: 'Médio',
  },
  {
    slug: 'gastronomia',
    name: 'Gastronomia',
    icon: UtensilsCrossed,
    tone: 'gold',
    description: 'Pratos típicos, doçaria conventual, queijos, petiscos e néctares.',
    questions: '1.068',
    difficulty: 'Fácil',
  },
  {
    slug: 'personalidades',
    name: 'Personalidades',
    icon: Lightbulb,
    tone: 'primary',
    description: 'Figuras históricas, escritores, cientistas, artistas e atletas lendários.',
    questions: '800',
    difficulty: 'Médio',
  },
  {
    slug: 'mundo',
    name: 'Mundo',
    icon: Earth,
    tone: 'primary',
    description: 'Culturas globais, capitais, história mundial e geopolítica.',
    questions: '800',
    difficulty: 'Variado',
  },
  {
    slug: 'desporto',
    name: 'Desporto',
    icon: Medal,
    tone: 'red',
    description: 'Jogos Olímpicos, atletismo, ciclismo, surf, ténis e motores.',
    questions: '830',
    difficulty: 'Variado',
  },
  {
    slug: 'humor',
    name: 'Humor',
    icon: Laugh,
    tone: 'gold',
    description: 'Expressões populares, piadas, memes e tiradas inesquecíveis.',
    questions: '800',
    difficulty: 'Fácil',
  },
  {
    slug: 'musica',
    name: 'Música',
    icon: Music,
    tone: 'accent',
    description: 'Do Fado ao Rock, do Pop aos festivais e bandas lendárias.',
    questions: '824',
    difficulty: 'Variado',
  },
  {
    slug: 'cinema-tv',
    name: 'Cinema e Televisão',
    icon: Clapperboard,
    tone: 'red',
    description: 'Filmes icónicos, séries, atores, realizadores e grandes clássicos.',
    questions: '917',
    difficulty: 'Médio',
  },
  {
    slug: 'desafio-visual',
    name: 'Desafio Visual',
    icon: Eye,
    tone: 'accent',
    description: 'Fotografias reais, monumentos, bandeiras, mapas e desafios de observação.',
    questions: '189',
    difficulty: 'Médio',
    special: true,
  },
  {
    slug: 'modo-maluco',
    name: 'Modo Maluco',
    icon: Laugh,
    tone: 'red',
    description: 'Humor absurdo, armadilhas e lógica com um toque de caos.',
    questions: '1.418',
    difficulty: 'Variado',
    special: true,
  },
]

export type Player = {
  pos: number
  name: string
  district: string
  level: number
  xp: string
}

export type EquippedCosmetics = {
  avatar?: string | null
  avatarId?: string | null
  arena?: string | null
  frame?: string | null
  title?: string | null
  titleId?: string | null
  titleName?: string | null
  theme?: string | null
  aura?: string | null
  sfx?: string | null
  soundpack?: string | null
  streak_effect?: string | null
  [key: string]: any
}

export type UserProfile = {
  usernamePending?: boolean
  usernameChosen?: boolean
  historical_conquests?: Array<{ eventId: string; eventName: string; placement: number; rewardName: string; title: string; acordas: number; rewardId?: string; conqueredAt?: string }>
  event_rewards?: Record<string, { position?: number; placement?: number; amount?: number; acordas?: number; title?: string; trophyName?: string; rewardId?: string }>

  dailyReward?: { lastClaimedDate: string; currentDay: number }
  uid: string
  displayName: string
  username?: string
  email: string
  photoURL: string
  avatar?: string
  district: string
  districtLocked?: boolean
  city?: string
  cityLocked?: boolean
  representedDistrict?: string
  representedCity?: string
  level: number
  xp: number
  euros: number
  coins?: number
  acordas?: number
  moedas?: number
  rating?: number
  streak: number
  gamesPlayed: number
  wins?: number
  losses?: number
  draws?: number
  wins1v1?: number
  losses1v1?: number
  draws1v1?: number
  questionsAnswered?: number
  correctAnswers: number
  incorrectAnswers: number
  totalQuestions: number
  bestStreak: number
  malucoGamesPlayed?: number
  malucoCorrectAnswers?: number
  unlockedAchievements: string[]
  claimedAchievements?: Record<string, boolean>
  categoryStats?: Record<string, any>
  stats?: Record<string, any>
  isFounder?: boolean
  answeredQuestionIds?: string[]
  badges?: string[]
  title?: string
  equippedTitle?: string
  equippedTitleId?: string
  ownedTitleIds?: string[]
  equippedFrame?: string | null
  equippedArena?: string | null
  equippedEmotes?: string[]
  equippedTaunts?: string[]
  unlockedArenas?: string[]
  unlockedFrames?: string[]
  unlockedAvatars?: string[]
  itemsPurchased?: string[]
  preferences?: Record<string, any>
  districtPoints?: number
  districtGamesPlayed?: number
  cityPoints?: number
  cityGamesPlayed?: number
  multiplayer?: Record<string, any>
  events?: Record<string, any>
  consumables?: {
    help5050?: number
    freezeTime?: number
    publicVote?: number
    hints?: number
  }
  inventory?: any
  equipped?: EquippedCosmetics
  lastVaultOpenedAt?: number | null
  dailyVault?: Record<string, any> | null
  dailyMissions?: {
    date: string
    questionsAnswered: number
    correctAnswers: number
    matchesPlayed: number
    bestStreak: number
    claimed: Record<string, boolean>
    lastUpdated?: any
  }
  activeSession?: { sessionId: string; startedAt?: any; platform?: string } | null
  currentSessionId?: string | null
  createdAt?: unknown
  lastActiveAt?: unknown
  updatedAt?: unknown
}

export const NATIONAL_TOP: Player[] = []

export type District = {
  pos: number
  name: string
  players: string
  xp: string
}

export const DISTRICTS: District[] = [
  { pos: 1, name: 'Porto', players: '0', xp: '0' },
  { pos: 2, name: 'Lisboa', players: '0', xp: '0' },
  { pos: 3, name: 'Braga', players: '0', xp: '0' },
  { pos: 4, name: 'Aveiro', players: '0', xp: '0' },
  { pos: 5, name: 'Coimbra', players: '0', xp: '0' },
  { pos: 6, name: 'Setúbal', players: '0', xp: '0' },
  { pos: 7, name: 'Vila Real', players: '0', xp: '0' },
  { pos: 8, name: 'Viseu', players: '0', xp: '0' },
  { pos: 9, name: 'Leiria', players: '0', xp: '0' },
  { pos: 10, name: 'Santarém', players: '0', xp: '0' },
  { pos: 11, name: 'Faro', players: '0', xp: '0' },
  { pos: 12, name: 'Viana do Castelo', players: '0', xp: '0' },
  { pos: 13, name: 'Castelo Branco', players: '0', xp: '0' },
  { pos: 14, name: 'Guarda', players: '0', xp: '0' },
  { pos: 15, name: 'Bragança', players: '0', xp: '0' },
  { pos: 16, name: 'Évora', players: '0', xp: '0' },
  { pos: 17, name: 'Beja', players: '0', xp: '0' },
  { pos: 18, name: 'Portalegre', players: '0', xp: '0' },
  { pos: 19, name: 'Açores', players: '0', xp: '0' },
  { pos: 20, name: 'Madeira', players: '0', xp: '0' },
]

export type Level = {
  level: number
  title: string
  xp: string
}

export const LEVELS: Level[] = PROGRESSION_LEVELS.map((tier) => ({
  level: tier.level,
  title: tier.cleanTitle,
  xp: tier.xpRequired.toLocaleString('pt-PT'),
}))

export type Mission = {
  icon: 'target' | 'flame' | 'brain'
  title: string
  reward: string
  progress: number
  total: number
  gold?: boolean
}

export const MISSIONS: Mission[] = [
  {
    icon: 'target',
    title: 'Responder a 10 perguntas',
    reward: '+100 XP',
    progress: 3,
    total: 10,
  },
  {
    icon: 'flame',
    title: 'Acertar 5 seguidas',
    reward: '+€50',
    progress: 4,
    total: 5,
    gold: true,
  },
  {
    icon: 'brain',
    title: 'Jogar 3 partidas',
    reward: '+150 XP',
    progress: 1,
    total: 3,
  },
]

export const WEEK_DAYS = [
  { label: 'Seg', done: true },
  { label: 'Ter', done: true },
  { label: 'Qua', done: true },
  { label: 'Qui', done: true },
  { label: 'Sex', done: true },
  { label: 'Sáb', done: true },
  { label: 'Dom', done: true },
]

export type GameEvent = {
  title: string
  tag: string
  tone: Tone
  reward: string
  timeLeft: string
  icon: 'flag' | 'flame' | 'medal' | 'laugh'
}

export const EVENTS: GameEvent[] = []

export type Achievement = {
  id: string
  icon: 'coins' | 'star' | 'trophy' | 'flame' | 'crown'
  title: string
  text: string
  tone: Tone
}

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'euros-virtuais',
    icon: 'coins',
    title: 'Euros virtuais',
    text: 'Moeda do jogo para desbloquear extras.',
    tone: 'gold',
  },
  {
    id: 'xp',
    icon: 'star',
    title: 'XP',
    text: 'Sobe de nível a cada resposta certa.',
    tone: 'primary',
  },
  {
    id: 'conquistas',
    icon: 'trophy',
    title: 'Conquistas',
    text: 'Coleciona distintivos raros.',
    tone: 'gold',
  },
  {
    id: 'streak',
    icon: 'flame',
    title: 'Streak',
    text: 'Joga todos os dias sem falhar.',
    tone: 'red',
  },
  {
    id: 'rankings',
    icon: 'crown',
    title: 'Rankings',
    text: 'Chega ao topo nacional e do teu distrito.',
    tone: 'primary',
  },
]

export type QuizQuestion = {
  id?: string | number
  category: string
  subcategory?: string
  district?: string
  city?: string
  difficulty?: string | number
  index: number
  total: number
  question: string
  options: {
    key: 'A' | 'B' | 'C' | 'D'
    text: string
  }[]
  correct: 'A' | 'B' | 'C' | 'D'
  explanation: string
  points: number
  image?: string
}

const playableDemoRows = [...(questions as any[]).filter(q => !String(q.category || q.tema || '').toLowerCase().includes('maluco') && !String(q.question || '').toLowerCase().includes('modo maluco')), ...chaosQuestions]
const allQuestions: QuizQuestion[] = playableDemoRows.map((q, i) => {
  let correctIndex = -1
  if (typeof q.correctAnswer === 'number') {
    correctIndex = q.correctAnswer
  } else if (typeof q.correct === 'string' && ['A', 'B', 'C', 'D'].includes(q.correct)) {
    correctIndex = ['A', 'B', 'C', 'D'].indexOf(q.correct)
  } else if (Array.isArray(q.options)) {
    const rawOptions = q.options.map((opt: any) => typeof opt === 'string' ? opt : opt.text)
    correctIndex = rawOptions.indexOf(q.correctAnswer || q.correct)
  }

  const correctKey = ['A', 'B', 'C', 'D'][correctIndex >= 0 && correctIndex < 4 ? correctIndex : 0] as 'A' | 'B' | 'C' | 'D'
  const diff = String(q.difficulty || '').toLowerCase()
  const points = diff === 'difícil' || diff === 'dificil' ? 300 : diff === 'médio' || diff === 'medio' ? 200 : 100

  const options = Array.isArray(q.options)
    ? q.options.map((opt: any, optIdx: number) => {
        const text = typeof opt === 'string' ? opt : opt.text || ''
        return { key: ['A', 'B', 'C', 'D'][optIdx] as 'A' | 'B' | 'C' | 'D', text }
      })
    : []

  const rawQuestionText = String(q.question || '').trim()
  const isMaluco = rawQuestionText.toLowerCase().includes('modo maluco') || String(q.category || '').toLowerCase().includes('maluco')
  const cleanQuestion = cleanQuestionPrompt(rawQuestionText)
  const cleanCategory = isMaluco ? 'Modo Maluco' : (q.category || 'Portugal')


  return {
    ...q,
    id: q.id || `q_${i + 1}`,
    question: cleanQuestion,
    category: cleanCategory,
    index: i + 1,
    total: playableDemoRows.length,
    points,
    options,
    correct: correctKey,
    explanation: q.explanation || `Resposta correta: ${correctKey}`,
  }
})

export const ALL_QUIZ_QUESTIONS: QuizQuestion[] = allQuestions

export const MODO_MALUCO_QUESTIONS: QuizQuestion[] = allQuestions.filter(q => q.category === 'Modo Maluco')

export const DEMO_QUIZ: QuizQuestion[] = MODO_MALUCO_QUESTIONS.slice(0, 5)
