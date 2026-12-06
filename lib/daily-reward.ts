import { auth } from '@/lib/firebase'
import type { ClaimRewardResult } from '@/lib/daily-reward-core'
export * from '@/lib/daily-reward-core'

export async function claimDailyReward(userId: string): Promise<ClaimRewardResult> {
  const user = auth.currentUser
  if (!user || user.uid !== userId) return {success:false,error:'Utilizador não autenticado.'}
  try {
    const token = await user.getIdToken()
    const res = await fetch('/api/daily-reward', {method:'POST', headers:{Authorization:'Bearer '+token}, cache:'no-store'})
    const data = await res.json()
    if (!res.ok) return {success:false,error:data.error || 'Não foi possível guardar a recompensa.'}
    if (auth.currentUser?.uid === userId && data.success) {
      window.dispatchEvent(new CustomEvent('profile_updated',{detail:{uid:userId,xp:data.newTotalXp,level:data.newLevel,coins:data.newTotalCoins,dailyReward:data.dailyReward}}))
    }
    return data
  } catch { return {success:false,error:'Sem confirmação do servidor. Tenta novamente.'} }
}
