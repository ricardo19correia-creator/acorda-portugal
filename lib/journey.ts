/** National Journey: separate from the historical prestige ranks. All thresholds are permanent. */
export const JOURNEY_MAX = 2027
// Keep the stored claim and inventory IDs: previous winners keep the reward and cannot claim it twice.
export const JOURNEY_FINAL_REWARD_ID = 'journey_1000'
export const JOURNEY_FINAL_ARENA_ID = 'arena_journey_1000'
const LEGACY_MAX_STEPS = 999
const LEGACY_MAX_XP = 3_000_000
export function journeyThreshold(level: number) {
  const n = Math.min(JOURNEY_MAX - 1, Math.max(0, Math.floor(level || 1) - 1))
  // Retain every existing threshold; extend the curve without changing past XP.
  return Math.floor(250 * n + (LEGACY_MAX_XP - 250 * LEGACY_MAX_STEPS) * n * n / (LEGACY_MAX_STEPS * LEGACY_MAX_STEPS))
}
export const JOURNEY_MAX_XP = journeyThreshold(JOURNEY_MAX)
export function journeyProgress(xp: number) {
  const total = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0
  let low = 1, high = JOURNEY_MAX
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (journeyThreshold(mid) <= total) low = mid
    else high = mid - 1
  }
  const start = journeyThreshold(low), next = journeyThreshold(Math.min(low + 1, JOURNEY_MAX))
  return { level: low, xp: total, nextXp: next, remaining: Math.max(0, next - total), percent: low === JOURNEY_MAX ? 100 : Math.min(100, (total - start) / (next - start) * 100) }
}
export const MASTERY_CATEGORIES = [
  ['portugal','Portugal','🇵🇹','#38d9a0'], ['futebol-portugues','Futebol Português','⚽','#5eb6e8'],
  ['historia','História','🏛️','#eac477'], ['gastronomia','Gastronomia','🍴','#f29a64'],
  ['geografia','Geografia','🌍','#66dca9'], ['atualidade','Atualidade','📰','#7ebde8'],
  ['cultura','Cultura','🎭','#d6a5ec'], ['portugal-politico','Política Portuguesa','⚖️','#d9bd82'],
  ['empresas-portuguesas','Empresas Portuguesas','🏢','#9dcae4'], ['ciencia-tecnologia','Ciência e Tecnologia','⚗️','#59e2df'],
  ['personalidades','Personalidades','⭐','#efca86'], ['mundo','Mundo','🌐','#85b6fa'],
  ['desporto','Desporto','🏅','#ffad72'], ['humor','Humor','😄','#f2ca6f'],
  ['musica','Música','🎵','#c9a0ff'], ['cinema-tv','Cinema e TV','🎬','#f5a2ad'],
  ['desafio-visual','Desafio Visual','👁️','#6fe4d5'], ['modo-maluco','Modo Maluco','⚡','#ff9bcf'],
] as const
export const MASTERY_TARGETS = [1, 4, 8, 15, 24, 35, 48, 62, 75, 90] as const
export const masteryLevel = (correct: number) => MASTERY_TARGETS.filter(n => n <= correct).length
export type JourneyReward = { id: string; label: string; coins?: number; xp?: number; aid?: 'AID_002'|'AID_003'|'AID_004'; quantity?: number; call?: boolean; cosmetic?: 'frames'|'titles'|'arenas'; item?: string }
export const masteryReward = (slug: string, level: number): JourneyReward => {
  const id = 'mastery_' + slug + '_' + level
  const rewards: Omit<JourneyReward,'id'>[] = [
    { label: '250 Acordas', coins: 250 }, { label: '2 × 50/50', aid: 'AID_002', quantity: 2 },
    { label: '150 XP + 500 Acordas', xp: 150, coins: 500 }, { label: '2 × Congelar tempo', aid: 'AID_004', quantity: 2 },
    { label: 'Insígnia de especialista + 750 Acordas', coins: 750 }, { label: '1 × Chamada do fundador', call: true },
    { label: 'Moldura rara exclusiva', cosmetic: 'frames', item: 'frame_mastery_' + slug + '_rare' },
    { label: 'Moldura épica exclusiva', cosmetic: 'frames', item: 'frame_mastery_' + slug + '_epic' },
    { label: 'Título de mestre exclusivo', cosmetic: 'titles', item: 'title_mastery_' + slug },
    { label: 'Arena lendária exclusiva', cosmetic: 'arenas', item: 'arena_mastery_' + slug },
  ]
  return { id, ...rewards[level - 1] }
}
export const JOURNEY_MILESTONES = [5,10,25,50,100,200,300,400,500,600,700,800,900,JOURNEY_MAX] as const
export function journeyReward(level: number): JourneyReward {
  const id = 'journey_' + level
  if (level === JOURNEY_MAX) return { id: JOURNEY_FINAL_REWARD_ID, label: 'Arena Trono da Nação + 25.000 Acordas', coins: 25000, cosmetic: 'arenas', item: JOURNEY_FINAL_ARENA_ID }
  if ([100,300,500,700,900].includes(level)) return {id, label: 'Moldura exclusiva da Jornada + Acordas', coins: level * 10, cosmetic:'frames', item:'frame_journey_' + level}
  if ([200,400,600,800].includes(level)) return {id, label:'Título exclusivo da Jornada + Acordas', coins:level * 10, cosmetic:'titles', item:'title_journey_' + level}
  return { id, label: (level * 20).toLocaleString('pt-PT') + ' Acordas', coins: level * 20 }
}
export type JourneyState = { correctIds: Record<string,string[]>; claimed: string[] }
export type MasteryAdvancement = { slug:string; level:number; added:number }
export function readJourney(data: unknown): JourneyState {
  const raw = (data || {}) as Partial<JourneyState>
  const correctIds: Record<string,string[]> = {}
  for (const [slug] of MASTERY_CATEGORIES) {
    if (Array.isArray(raw.correctIds?.[slug])) correctIds[slug] = [...new Set(raw.correctIds[slug].filter(id => typeof id === 'string'))].slice(0,90)
  }
  return { correctIds, claimed: Array.isArray(raw.claimed) ? [...new Set(raw.claimed.filter(id => typeof id === 'string'))] : [] }
}
export function recordMastery(state: JourneyState, answers: {id:string;category:string}[]) {
  const next = readJourney(state)
  const advancements: MasteryAdvancement[] = []
  for (const [slug] of MASTERY_CATEGORIES) {
    const previous = next.correctIds[slug] || []
    const ids = [...new Set([...previous, ...answers.filter(a => a.category === slug).map(a => a.id)])].slice(0,90)
    if (ids.length > previous.length) {
      next.correctIds[slug] = ids
      advancements.push({slug, level: masteryLevel(ids.length), added: ids.length - previous.length})
    }
  }
  return { state: next, advancements }
}
export function eligibleRewards(state: JourneyState, xp: number) {
  const rewards: JourneyReward[] = []
  for (const [slug] of MASTERY_CATEGORIES) for (let l=1; l<=masteryLevel(state.correctIds[slug]?.length || 0); l++) rewards.push(masteryReward(slug,l))
  const earnedLevel = journeyProgress(xp).level
  for (const level of JOURNEY_MILESTONES) if (earnedLevel >= level) rewards.push(journeyReward(level))
  return rewards.filter(r => !state.claimed.includes(r.id))
}
export const DIFFICULTY_NAMES = ['Fácil','Normal','Difícil','Especialista','Lendária'] as const
export function questionTier(value: unknown) { const n = Number(value); return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 3 }
export const difficultyFactor = (value: unknown) => [1,1.2,1.5,2,3][questionTier(value)-1]
export function verifiedDifficultyXp(tiers: unknown[]) {
  return Math.max(10, Math.round(tiers.reduce<number>((sum,tier) => sum + 60 * difficultyFactor(tier),0)))
}
/** Prioritise unseen questions, then target two per difficulty with national category diversity. */
export function progressiveQuestions<T extends {id:string;category?:string;difficulty?:unknown}>(pool:T[], count:number, seen:Set<string>, national:boolean, recent:string[] = []) {
  const unique = [...new Map(pool.filter(q=>q?.id).map(q=>[q.id,q])).values()]
  const buckets = unique.filter(q=>!seen.has(q.id))
  for(let i=buckets.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[buckets[i],buckets[j]]=[buckets[j],buckets[i]]}
  const recency=new Map(recent.map((id,i)=>[id,i]))
  const old = unique.filter(q=>seen.has(q.id)).sort((a,b)=>(recency.get(b.id)??Number.MAX_SAFE_INTEGER)-(recency.get(a.id)??Number.MAX_SAFE_INTEGER))
  const selected:T[] = [], uses:Record<string,number> = {}
  for(let i=0;i<Math.min(count,unique.filter(q=>!seen.has(q.id)).length);i++){
    const desired = Math.min(5,1+Math.floor(i*5/count))
    const source = buckets
    if(!source.length)break
    let best=0, score=Infinity
    for(let j=0;j<source.length;j++){
      const q=source[j], s=Math.abs(questionTier(q.difficulty)-desired)*10+(national?(uses[q.category||'']||0)*2:0)+(buckets.length?0:j/source.length)
      if(s<score){score=s;best=j}
    }
    const q=source.splice(best,1)[0]; selected.push(q); uses[q.category||'']=(uses[q.category||'']||0)+1
  }
  return selected.sort((a,b)=>questionTier(a.difficulty)-questionTier(b.difficulty))
}
