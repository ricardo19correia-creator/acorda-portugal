import { AID_ARTWORK } from '@/lib/aid-artwork'
import type { VaultRewardInfo } from '@/lib/vault-service'

/** Presentation follows the authoritative result, never chooses or changes it.
 * The numbered coin models do not have an amount baked into the image; if the
 * admin customises an amount, the exact returned amount remains the headline. */
const base = '/images/vault/rewards'
export type RewardEffect = 'coins-small' | 'coins-stack' | 'coins-casket' | 'coins-jackpot' | 'split' | 'freeze' | 'audience' | 'generic'

export interface VaultRewardPresentation {
  image: string | null
  effect: RewardEffect
  accent: string
  softAccent: string
  label: string
  particles: number
}

const coins: Record<number, VaultRewardPresentation> = {
  50: { image: base+'/50-acordas.webp', effect: 'coins-small', accent: '#e8c78b', softAccent: '#8f6633', label: 'Moeda virtual', particles: 24 },
  100: { image: base+'/100-acordas.webp', effect: 'coins-stack', accent: '#f6d990', softAccent: '#ad8238', label: 'Moeda virtual', particles: 32 },
  250: { image: base+'/250-acordas.webp', effect: 'coins-casket', accent: '#ffde8d', softAccent: '#c48b37', label: 'Moeda virtual', particles: 40 },
  500: { image: base+'/500-acordas.webp', effect: 'coins-jackpot', accent: '#fff0b0', softAccent: '#cc923b', label: 'Grande prémio', particles: 52 },
}
const aids: Partial<Record<NonNullable<VaultRewardInfo['aidId']>, VaultRewardPresentation>> = {
  AID_002: { image: AID_ARTWORK.AID_002, effect: 'split', accent: '#80f5c2', softAccent: '#159579', label: 'Ajuda de jogo', particles: 30 },
  AID_004: { image: AID_ARTWORK.AID_004, effect: 'freeze', accent: '#a1e9ff', softAccent: '#3e95cd', label: 'Ajuda de jogo', particles: 34 },
  AID_003: { image: AID_ARTWORK.AID_003, effect: 'audience', accent: '#d8b7ff', softAccent: '#7856c0', label: 'Ajuda de jogo', particles: 34 },
}

export function getVaultRewardPresentation(reward: VaultRewardInfo): VaultRewardPresentation {
  if (reward.type === 'acordas') return coins[reward.amount] ?? {
    ...coins[100], effect: 'coins-stack', label: 'Moeda virtual',
  }
  const aidId = reward.aidId ?? (reward.id === 'HELP_5050' ? 'AID_002' : reward.id === 'HELP_FREEZE_15' ? 'AID_004' : reward.id === 'HELP_AUDIENCE' ? 'AID_003' : undefined)
  if (aidId && aids[aidId]) return aids[aidId]!
  return { image: null, effect: 'generic', accent: '#f7d8a1', softAccent: '#b88e4c', label: 'Ajuda de jogo', particles: 24 }
}
