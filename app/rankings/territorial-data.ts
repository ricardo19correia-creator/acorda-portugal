import type { DistrictCardData, RankingPlayer } from '@/lib/rankings'
import { normalize } from './arena-data'

export function territorialObjective(cards:DistrictCardData[], name:string) {
  const territory=cards.find(c=>c.name===name)
  if(!territory)return null
  const ranked=cards.filter(c=>c.pos>0).sort((a,b)=>a.pos-b.pos)
  const xp=Math.max(0,territory.totalXp)
  if(territory.pos===1){
    const rival=ranked[1]
    return {kind:'lead' as const,rival:rival?.name||null,gap:Math.max(0,xp-(rival?.totalXp||0)),progress:100}
  }
  const rival=territory.pos>1?ranked.find(c=>c.pos===territory.pos-1):ranked.at(-1)
  const goal=(rival?.totalXp||0)+1
  return {kind:'chase' as const,rival:rival?.name||null,gap:Math.max(1,goal-xp),progress:Math.min(100,xp/goal*100)}
}
export function playerContribution(player:RankingPlayer|undefined, territory:DistrictCardData|undefined) {
  if(!player||!territory||normalize(player.district)!==normalize(territory.name))return null
  return {xp:Math.max(0,player.xp),percent:territory.totalXp>0?Math.min(100,Math.max(0,player.xp)/territory.totalXp*100):0}
}
export function compareTerritories(cards:DistrictCardData[], prior:DistrictCardData[]) {
  const old=new Map(prior.map(c=>[c.name,c]))
  return Object.fromEntries(cards.flatMap(c=>{
    const p=old.get(c.name)
    if(!p||p.totalXp===c.totalXp&&p.pos===c.pos)return []
    return [[c.name,{xp:c.totalXp-p.totalXp,from:p.pos,to:c.pos}]]
  })) as Record<string,{xp:number;from:number;to:number}>
}
