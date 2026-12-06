import { FieldValue, type Firestore, type Transaction, type DocumentSnapshot } from 'firebase-admin/firestore'
import { readJourney, recordMastery } from '@/lib/journey'
import { QuestionRegistry } from '@/lib/question-system/registry'
export function journeyRef(db: Firestore, uid: string) { return db.collection('playerJourney').doc(uid) }
/** Only pass answers already checked against the official answer key. Resolves category independently. */
export function saveVerifiedMastery(tx: Transaction, db: Firestore, uid: string, snapshot: DocumentSnapshot, answers: {questionId: string | number; isCorrect?: boolean}[]) {
  const registry = QuestionRegistry.getInstance()
  const verified = answers.filter(a => a.isCorrect).flatMap(a => {
    const q = registry.getQuestionById(String(a.questionId))
    return q ? [{id:q.id,category:q.category}] : []
  })
  const {state,advancements} = recordMastery(readJourney(snapshot.data()), verified)
  if (advancements.length) tx.set(journeyRef(db,uid), {...state,updatedAt:FieldValue.serverTimestamp()})
  return advancements
}
