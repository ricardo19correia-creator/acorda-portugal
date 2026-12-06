export interface DailyRewardItem {
  day: number
  label: string
  rewardText: string
  coins?: number
  xp?: number
  powerUp?: 'help5050' | 'freezeTime' | 'publicVote'
  icon: string
  description: string
}

export const DAILY_REWARDS_SCHEDULE: DailyRewardItem[] = [
  {
    day: 1,
    label: 'Dia 1',
    rewardText: '+€25 Moedas',
    coins: 25,
    icon: '🪙',
    description: 'Bónus de boas-vindas do primeiro dia.',
  },
  {
    day: 2,
    label: 'Dia 2',
    rewardText: '+150 XP',
    xp: 150,
    icon: '⭐',
    description: 'Acelera a subida de nível do teu perfil.',
  },
  {
    day: 3,
    label: 'Dia 3',
    rewardText: '1x Ajuda 50/50',
    powerUp: 'help5050',
    icon: '🎯',
    description: 'Elimina duas alternativas erradas numa pergunta difícil.',
  },
  {
    day: 4,
    label: 'Dia 4',
    rewardText: '+€50 Moedas',
    coins: 50,
    icon: '🪙',
    description: 'Enche a tua carteira para comprar novos avatares na Loja.',
  },
  {
    day: 5,
    label: 'Dia 5',
    rewardText: '1x Congelar Tempo',
    powerUp: 'freezeTime',
    icon: '❄️',
    description: 'Ganha tempo extra de reflexão no solo ou nos duelos 1v1.',
  },
  {
    day: 6,
    label: 'Dia 6',
    rewardText: '+300 XP',
    xp: 300,
    icon: '⭐',
    description: 'Grande impulso de experiência para o ranking de Portugal.',
  },
  {
    day: 7,
    label: 'Dia 7',
    rewardText: '+€100 & +500 XP',
    coins: 100,
    xp: 500,
    icon: '👑',
    description: 'Grande recompensa semanal para quem completa 7 dias seguidos!',
  },
]

export function getTodayDateString(): string {
  // Timezone de Portugal (Europe/Lisbon)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date())
}

export function getYesterdayDateString(): string {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(d)
}

export interface DailyRewardStatus {
  canClaim: boolean
  currentDay: number
  lastClaimedDate: string | null
}

export function evaluateDailyRewardStatus(profile: any): DailyRewardStatus {
  const today = getTodayDateString()
  const yesterday = getYesterdayDateString()

  const dailyInfo = profile?.dailyReward || {}
  const lastDate = dailyInfo.lastClaimedDate || null
  const savedDay = typeof dailyInfo.currentDay === 'number' ? dailyInfo.currentDay : 0

  if (lastDate === today) {
    return {
      canClaim: false,
      currentDay: savedDay || 1,
      lastClaimedDate: lastDate,
    }
  }

  if (lastDate === yesterday) {
    const nextDay = savedDay >= 7 ? 1 : savedDay + 1
    return {
      canClaim: true,
      currentDay: nextDay,
      lastClaimedDate: lastDate,
    }
  }

  // Se nunca jogou ou quebrou a sequência
  return {
    canClaim: true,
    currentDay: 1,
    lastClaimedDate: lastDate,
  }
}

export interface ClaimRewardResult {
  success: boolean
  alreadyClaimed?: boolean
  error?: string
  reward?: DailyRewardItem
  currentDay?: number
  newTotalXp?: number
  newTotalCoins?: number
  newLevel?: number
}

