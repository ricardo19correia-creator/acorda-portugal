import type { MissionBoard } from '@/lib/daily-missions-core'
export type { DailyMissionWithProgress, DailyMissionDefinition } from '@/lib/daily-missions-core'

export interface ClaimRewardResult extends MissionBoard {
  success: boolean; alreadyClaimed: boolean; xpEarned: number; coinsEarned: number; xp: number; coins: number; message: string
}
export async function fetchDailyMissions(token?:string, claim?:{date:string;missionId:string}):Promise<ClaimRewardResult> {
  const response=await fetch('/api/daily-missions',{
    method:claim?'POST':'GET',cache:'no-store',
    headers:{...(token?{Authorization:'Bearer '+token}:{}),...(claim?{'Content-Type':'application/json'}:{})},
    ...(claim?{body:JSON.stringify(claim)}:{})
  })
  const data=await response.json()
  if(!response.ok||!data.success||!Array.isArray(data.missions))throw new Error(data.error||'Não foi possível confirmar as missões.')
  return {...data,message:claim?(data.alreadyClaimed?'Esta recompensa já foi recebida.':`Prémio confirmado! +${data.xpEarned} XP e +${data.coinsEarned} Acordas.`):''}
}
