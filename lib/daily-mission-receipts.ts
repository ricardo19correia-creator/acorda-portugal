// Server-only receipt written inside the exact transaction that persists a match reward.
import { FieldValue, type Firestore, type Transaction } from 'firebase-admin/firestore'
import { lisbonDate, type MissionMatch } from '@/lib/daily-missions-core'
export function recordDailyMissionMatch(tx:Transaction,db:Firestore,uid:string,match:MissionMatch,now=Date.now()) {
  tx.set(db.collection('dailyMissionProgress').doc(uid).collection('receipts').doc(match.id), {
    ...match, uid, date:lisbonDate(now), recordedAt:FieldValue.serverTimestamp(),
  })
}
