import { futureWeekStart } from './future-week'
import { isOpenFutureQuestion } from './future-daily-edition'
import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import { xpProgress } from '@/lib/xp-integrity'
import { verifiedDifficultyXp } from '@/lib/journey'
import { FUTURE_CATEGORY } from '@/lib/future-entry'

const FIRST_PREDICTION_XP = verifiedDifficultyXp([1])
type ApprovedEdition = Readonly<{
  id:string; opensAt:number; status:'open'|'draft';
  questions: readonly Readonly<{ id:string; options:readonly string[]; closesAt:number; outcome?:{type:string} }>[];
}>

export class FutureSaveError extends Error {
  constructor(public readonly reason:'invalid'|'closed'|'account') { super(reason) }
}

/**
 * Internal transaction; callers must pass the verified account UID and load a
 * complete, validated official edition on the server. Never pass the request's
 * choice as XP, let a client upload the edition, or enable this on draft data.
 */
export async function saveFuturePlayerPrediction(db:Firestore, uid:string, edition:ApprovedEdition, questionId:string, choice:number,
  getNow:()=>number=Date.now) {
  if(!uid||uid.includes('/')||!/^\d{4}-\d{2}-\d{2}$/.test(edition.id)||!/^[a-z0-9][a-z0-9-]{0,80}$/.test(questionId)
     ||edition.questions.length!==140) throw new FutureSaveError('invalid')
  const q=edition.questions.find(q=>q.id===questionId)
  if(!q||!Number.isSafeInteger(choice)||choice<0||choice>=q.options.length)throw new FutureSaveError('invalid')
  const player=db.collection('users').doc(uid)
  const day=player.collection('futurePredictions').doc(edition.id)
  const publicProfile=db.collection('publicProfiles').doc(uid)
  const participation=db.collection('futureWeekParticipation').doc(futureWeekStart(edition.id)).collection('players').doc(uid)
  return db.runTransaction(async tx=>{
    const [profile,daySnapshot]=await tx.getAll(player,day)
    const savedAt=getNow()
    if(edition.status!=='open'||!Number.isSafeInteger(savedAt)||savedAt<edition.opensAt||!isOpenFutureQuestion(q,savedAt))
      throw new FutureSaveError('closed')
    const data=profile.data()
    if(!data||data.banned===true||data.suspended===true)throw new FutureSaveError('account')
    const choices:Record<string,number>=daySnapshot.get('choices')||{}
    const first=!Object.hasOwn(choices,questionId)
    const xpEarned=first?FIRST_PREDICTION_XP:0
    const {xp:totalXp,level}=xpProgress(data,xpEarned)
    if(first||choices[questionId]!==choice){
      tx.set(day,{choices:{...choices,[questionId]:choice},edition:edition.id,updatedAt:FieldValue.serverTimestamp()})
    }
    if(!daySnapshot.exists)tx.set(participation,{days:{[edition.id]:true}},{merge:true})
    if(first){
      const timestamp=FieldValue.serverTimestamp()
      tx.update(player,{xp:totalXp,'stats.totalXp':totalXp,level,updatedAt:timestamp})
      tx.set(publicProfile,{uid,xp:totalXp,level,updatedAt:timestamp},{merge:true})
      tx.create(player.collection('xp_transactions').doc(`futuro-${edition.id}-${questionId}`),{
        userId:uid,amount:xpEarned,sourceType:'future_participation',sourceId:FUTURE_CATEGORY.slug,createdAt:timestamp,
      })
    }
    return {day:edition.id,questionId,choice,savedAt,xpEarned,totalXp}
  })
}
