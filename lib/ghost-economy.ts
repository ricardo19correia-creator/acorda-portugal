export type GhostEconomy = {xp:number;acordas:number;items:string[];games:number}
export type GhostShopItem = {id:string;cost:number}
export const emptyGhostEconomy = ():GhostEconomy => ({xp:0,acordas:0,items:[],games:0})

export function settleGhostGame(
  current: GhostEconomy,
  result: {answered:number; correct:number; won:boolean},
  catalogue: readonly GhostShopItem[],
) {
  if(result.answered<3)return { economy:current, earnedXp:0, earnedAcordas:0, purchase:null as GhostShopItem|null }
  const score=Math.max(0,Math.min(10,Math.floor(result.correct)))
  const earnedXp=(result.won?180:90)+12*score
  const earnedAcordas=(result.won?18:9)+score
  const balance=current.acordas+earnedAcordas
  const purchase=catalogue.find(item=>Number.isSafeInteger(item.cost)&&item.cost>0&&item.cost<=balance&&!current.items.includes(item.id))??null
  return {
    economy:{xp:current.xp+earnedXp,acordas:balance-(purchase?.cost||0),
      games:current.games+1,items:purchase?[...current.items,purchase.id]:current.items},
    earnedXp,earnedAcordas,purchase,
  }
}
