import type { Question } from '@/src/types/quiz'
import { getSemanticFingerprint, normalizeText } from './deduplicator'

export function questionIdentity(q: Question): string {
  if(q.image) return 'visual:'+q.image
  if(q.factClusterId) return 'fact:'+q.factClusterId
  const prompt=getSemanticFingerprint(q.question)
  const answer=normalizeText(q.options?.[q.correctAnswer]||'')
  return 'text:'+(prompt||normalizeText(q.question))+':'+answer
}

export function eligibleQuestion(q:Question, now=Date.now()):boolean {
  if(!q||!q.id||!q.question||q.active===false|| (q.status && !['approved','published'].includes(q.status)))return false
  if(!Array.isArray(q.options)||q.options.length!==4||q.options.some(o=>typeof o!=='string'||!o.trim())||new Set(q.options.map(normalizeText)).size!==4||!Number.isInteger(q.correctAnswer)||q.correctAnswer<0||q.correctAnswer>3)return false
  if(q.validUntil && (!Number.isFinite(Date.parse(q.validUntil)) || Date.parse(q.validUntil+'T23:59:59Z')<now && Date.parse(q.validUntil)<now))return false
  // Claims that may change are not playable without an explicit verification date and validity.
  if(q.isCurrent && (!q.source||!q.verifiedAt||!q.validUntil||!Number.isFinite(Date.parse(q.verifiedAt))||Date.parse(q.verifiedAt)>now))return false
  return true
}
function shuffle<T>(values:T[]):T[]{const a=[...values];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
/** Identical eligibility and duplicate rules for the catalog and round selection. */
export function uniquePlayableQuestions(pool:Question[],history:ReadonlySet<string>=new Set(),now=Date.now()):Question[]{
  const seen=new Set(history),ids=new Set<string>(),keys=new Set<string>(),prompts=new Set<string>()
  const valid:Question[]=[]
  for(const q of pool)if(seen.has(q.id)){seen.add(questionIdentity(q));seen.add('prompt:'+normalizeText(q.question)+(q.image||''))}
  for(const q of pool){
    if(!eligibleQuestion(q,now))continue
    const key=questionIdentity(q),prompt='prompt:'+normalizeText(q.question)+(q.image||'')
    if(seen.has(q.id)||seen.has(key)||seen.has(prompt)||ids.has(q.id)||keys.has(key)||prompts.has(prompt))continue
    ids.add(q.id);keys.add(key);prompts.add(prompt);valid.push(q)
  }
  return valid
}

export function selectFreshQuestions(pool:Question[],count:number,history:ReadonlySet<string>=new Set(),balanceThemes=true):Question[]{
  const buckets=new Map<number,Question[]>()
  for(const q of uniquePlayableQuestions(shuffle(pool),history)){
    const level=q.difficulty>=1&&q.difficulty<=5?q.difficulty:2
    const list=buckets.get(level)||[];list.push(q);buckets.set(level,list)
  }
  // 10-round progression: 2 easy, 3 normal, 2 hard, 2 expert, 1 legendary where available.
  const pattern=[1,2,1,3,2,4,3,2,4,5]
  const picked:Question[]=[],themes=new Map<string,number>()
  const target=Math.max(0,Math.floor(count))
  for(let i=0;i<target;i++){
    const preferred=pattern[Math.min(9,Math.floor(i*10/Math.max(1,target)))]
    const levels=[1,2,3,4,5].sort((a,b)=>Math.abs(a-preferred)-Math.abs(b-preferred))
    const list=levels.map(l=>buckets.get(l)).find(l=>l&&l.length)
    if(!list)break
    let best=0,bestScore=Infinity
    for(let j=0;j<list.length;j++){
      const q=list[j],theme=balanceThemes?q.category:q.subcategory||q.category
      const sourcePenalty=q.source&&q.source!=='Arquivo Acorda Portugal'?0:1
      const score=(themes.get(theme)||0)*3+sourcePenalty
      if(score<bestScore){bestScore=score;best=j;if(score===0)break}
    }
    const [q]=list.splice(best,1);picked.push(q)
    const theme=balanceThemes?q.category:q.subcategory||q.category;themes.set(theme,(themes.get(theme)||0)+1)
  }
  return picked
}
