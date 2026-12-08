// The production Auth/profile reset has completed. This one-time follow-up
// only removes two legacy Firestore collections' OLD records. It can never
// delete Firebase Auth accounts or alter a new player's profile.
const RESET_ID = 'launch-reset-2026-12-08-r1'
const PROJECT = 'desafio-nacional-5fe71'
async function main() {
  if (process.env.VERCEL_ENV !== 'production' || process.env.AP_LAUNCH_RESET_ID !== RESET_ID) return
  const {initializeApp,cert,deleteApp}=require('firebase-admin/app')
  const {getFirestore,FieldValue}=require('firebase-admin/firestore')
  const projectId=process.env.FIREBASE_PROJECT_ID||process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  if(projectId!==PROJECT||!process.env.FIREBASE_CLIENT_EMAIL||!process.env.FIREBASE_PRIVATE_KEY)throw Error('RESET_WRONG_PROJECT_OR_CREDENTIALS')
  let privateKey=process.env.FIREBASE_PRIVATE_KEY.trim().replace(/^"|"$/g,'').replace(/\\n/g,'\n')
  if(!privateKey.includes('BEGIN PRIVATE KEY'))privateKey=Buffer.from(privateKey,'base64').toString('utf8')
  if(!privateKey.includes('BEGIN PRIVATE KEY'))throw Error('RESET_INVALID_CREDENTIALS')
  const app=initializeApp({projectId,credential:cert({projectId,clientEmail:process.env.FIREBASE_CLIENT_EMAIL,privateKey})})
  try {
    const db=getFirestore(app),marker=db.collection('launchOperations').doc(RESET_ID)
    const snapshot=await marker.get(),data=snapshot.data()
    if(data?.status!=='complete'||!data.completedAt?.toMillis)throw Error('RESET_COMPLETION_NOT_VERIFIED')
    if(data.supplementalCompletedAt){console.log('[LAUNCH CLEANUP] Already completed; no action');return}
    const cutoff=data.completedAt.toMillis()
    const tombstones=await db.collection('deleted_accounts').where('reason','==','launch-reset').get()
    const oldIds=new Set(tombstones.docs.map(d=>d.id))
    const old=(doc)=>doc.createTime.toMillis()<=cutoff||oldIds.has(doc.id)||oldIds.has(doc.data().uid)||oldIds.has(doc.data().userId)
    const summary={}
    for(const name of ['coin_transactions','presence']){
      const docs=await db.collection(name).get()
      const erase=docs.docs.filter(old)
      for(let i=0;i<erase.length;i+=400){const batch=db.batch();for(const d of erase.slice(i,i+400))batch.delete(d.ref);await batch.commit()}
      const remaining=await db.collection(name).get()
      if(remaining.docs.some(old))throw Error('LEGACY_RECORDS_REMAIN_'+name)
      summary[name]={oldRecordsDeleted:erase.length,newRecordsPreserved:remaining.size}
    }
    await marker.update({supplementalCompletedAt:FieldValue.serverTimestamp(),supplementalSummary:summary})
    console.log('[LAUNCH CLEANUP] VERIFIED '+JSON.stringify(summary))
  }finally{await deleteApp(app).catch(()=>{})}
}
main().catch(e=>{console.error('[LAUNCH CLEANUP] FAILED:',e?.code||e?.message||'unknown');process.exitCode=1})
