// ONE-TIME, owner-authorized launch reset. Never runs for local/preview builds.
// This executes only after a successful production build and is permanently
// disabled by the private Firestore completion marker. No public reset endpoint.
const RESET_ID = 'launch-reset-2026-12-08-r1'
const PROJECT = 'desafio-nacional-5fe71'
const OWNER_EMAIL = 'ricardo19correia@gmail.com'
const OWNER_UID = 'A4tBQnNi8ySw2lYUI7rlxAo2bKE2'
const PLAYER_COLLECTIONS = [
  'users','publicProfiles','playerSessions','publicPresence','verifiedPlayerPresence','serverPresence',
  'userQuestionHistory','aid_purchase_limits','playerJourney','lunaInventory','lunaCalls','lunaDailyBudget',
  'duelQueue','duels','gameRooms','games','activeMatches','gameResults','userStats','leaderboards','inventory',
  'competitionProfiles','competitionTickets','competitionMatches','competitionDays','competitionWeeks',
  'competitionFriends','competitionFriendCodes','competitionClubs','competitionMemberships',
  'achievementProgress','dailyMissionProgress','daily_vault_claims','adminUsers','botPlayers',
  'community_posts','community_reports','creatorPosts','creatorReports','publicacoes_comunidade',
  'feedback','reports','support_tickets','notifications','usernames','usernameReservations','usernameRegistry',
]
async function main() {
  if (process.env.VERCEL_ENV !== 'production' || process.env.AP_LAUNCH_RESET_ID !== RESET_ID) return
  const { initializeApp, cert, deleteApp } = require('firebase-admin/app')
  const { getAuth } = require('firebase-admin/auth')
  const { getFirestore, FieldValue } = require('firebase-admin/firestore')
  const { getStorage } = require('firebase-admin/storage')
  const { getDatabase } = require('firebase-admin/database')
  const { randomUUID } = require('node:crypto')
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  if (projectId !== PROJECT || !process.env.FIREBASE_CLIENT_EMAIL || !process.env.FIREBASE_PRIVATE_KEY) throw Error('RESET_WRONG_PROJECT_OR_CREDENTIALS')
  let privateKey = process.env.FIREBASE_PRIVATE_KEY.trim().replace(/^"|"$/g,'').replace(/\\n/g,'\n')
  if (!privateKey.includes('BEGIN PRIVATE KEY')) privateKey = Buffer.from(privateKey,'base64').toString('utf8')
  if (!privateKey.includes('BEGIN PRIVATE KEY')) throw Error('RESET_INVALID_CREDENTIALS')
  const app = initializeApp({projectId,credential:cert({projectId,clientEmail:process.env.FIREBASE_CLIENT_EMAIL,privateKey}),storageBucket:PROJECT+'.firebasestorage.app',databaseURL:'https://'+PROJECT+'-default-rtdb.firebaseio.com'})
  const db = getFirestore(app), auth = getAuth(app), marker = db.collection('launchOperations').doc(RESET_ID)
  const lease = randomUUID()
  const acquired = await db.runTransaction(async tx => {
    const snap = await tx.get(marker), data = snap.data() || {}
    if (data.status === 'complete') return false
    if (data.status === 'running' && Number(data.leaseUntil) > Date.now()) throw Error('RESET_ALREADY_RUNNING')
    tx.set(marker, {status:'running',lease,leaseUntil:Date.now()+20*60_000,startedAt:FieldValue.serverTimestamp(),ownerEmail:OWNER_EMAIL,creditAmount:4000000}, {merge:true})
    return true
  })
  if (!acquired) { console.log('[LAUNCH RESET] Already completed; no action.'); await deleteApp(app); return }
  const allUsers = async () => {
    const results=[]; let token
    do { const page=await auth.listUsers(1000,token); results.push(...page.users);token=page.pageToken } while(token)
    return results
  }
  try {
    const accounts = await allUsers()
    const owner=accounts.find(a=>a.uid===OWNER_UID)
    if (owner && (owner.email || '').toLowerCase() !== OWNER_EMAIL) throw Error('RESET_OWNER_ID_MISMATCH')
    const roots=await db.listCollections()
    const rootIds=new Set(roots.map(c=>c.id))
    const uidSet=new Set(accounts.map(x=>x.uid))
    for (const name of ['users','publicProfiles','playerSessions','publicPresence','verifiedPlayerPresence']) {
      for (const ref of await db.collection(name).listDocuments()) uidSet.add(ref.id)
    }
    console.log('[LAUNCH RESET] Preflight: '+accounts.length+' Auth accounts, '+uidSet.size+' player/profile IDs; owner present: '+Boolean(owner||accounts.some(a=>a.email?.toLowerCase()===OWNER_EMAIL)))
    console.log('[LAUNCH RESET] Firestore roots: '+[...rootIds].sort().join(', '))
    // Tombstones stop old browser sessions from recreating the deleted profiles.
    const markDeleted=async ids=>{
      for(let i=0;i<ids.length;i+=400){const batch=db.batch(); for(const uid of ids.slice(i,i+400)) batch.set(db.collection('deleted_accounts').doc(uid),{uid,deletedAt:FieldValue.serverTimestamp(),status:'DELETED',reason:'launch-reset'}, {merge:true});await batch.commit()}
    }
    await markDeleted([...uidSet])
    const eraseAccounts=async users=>{
      for(let i=0;i<users.length;i+=1000){const result=await auth.deleteUsers(users.slice(i,i+1000).map(x=>x.uid));if(result.failureCount)throw Error('RESET_AUTH_DELETE_FAILURE_'+result.failureCount)}
    }
    await eraseAccounts(accounts)
    // Only game/player collections on the explicit allowlist; do not touch
    // closed-test applications, operational settings, or real payment receipts.
    const cleaned=[]
    for(const name of PLAYER_COLLECTIONS){
      if(!rootIds.has(name))continue
      await db.recursiveDelete(db.collection(name)); cleaned.push(name)
    }
    // Delete virtual economy ledger entries; retain real purchase/refund receipts
    // to prevent re-use of payment tokens and preserve accounting obligations.
    const txSnap=await db.collection('transactions').get()
    const virtual=txSnap.docs.filter(doc=>{const d=doc.data();return !/GOOGLE_PLAY|STRIPE|PURCHASE_REAL|REFUND|CHARGEBACK|VIP_PURCHASE/.test(String(d.type||'').toUpperCase())&&!d.purchaseToken&&!d.stripeSessionId&&!d.paymentIntentId&&!d.orderId&&!d.amountEur})
    for(let i=0;i<virtual.length;i+=400){const batch=db.batch();for(const doc of virtual.slice(i,i+400))batch.delete(doc.ref);await batch.commit()}
    // Preserve all event definitions, clear every participant, match and reward.
    const eventRefs=await db.collection('events').listDocuments()
    for(const ref of eventRefs){
      const event=await ref.get()
      for(const child of await event.ref.listCollections())await db.recursiveDelete(child)
      if(!event.exists)continue
      const update={totalPlayers:FieldValue.delete(),totalMatches:FieldValue.delete(),top3:FieldValue.delete(),finalSnapshot:FieldValue.delete(),closureSnapshot:FieldValue.delete(),rankingFinal:FieldValue.delete(),winningTeam:FieldValue.delete(),teamStats:FieldValue.delete(),closedAt:FieldValue.delete(),updatedAt:FieldValue.serverTimestamp()}
      if(event.id==='coroa-de-portugal-2026'){update.rewardsDistributed=false;update.status=FieldValue.delete()}
      const teams=event.data().teams
      if(teams && typeof teams==='object')update.teams=Object.fromEntries(Object.entries(teams).map(([id,t])=>[id,{...t,points:0,playerCount:0,matchesPlayed:0}]))
      await event.ref.update(update)
    }
    // Remove only account-specific storage paths, never the public APK/assets.
    let storageDeleted=0, storageWarnings=0, rtdbCleaned=false
    const bucket=getStorage(app).bucket()
    for(const uid of uidSet){for(const prefix of ['avatars','users','community','uploads']){
      try{const [files]=await bucket.getFiles({prefix:prefix+'/'+uid});for(const file of files){if(file.name===prefix+'/'+uid||file.name.startsWith(prefix+'/'+uid+'/')||file.name.startsWith(prefix+'/'+uid+'.')){await file.delete({ignoreNotFound:true});storageDeleted++}}}catch{storageWarnings++}
    }}
    let database; let timeout
    try{database=getDatabase(app);await Promise.race([Promise.all(['users','presence','status'].map(path=>database.ref(path).remove())),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('RTDB_TIMEOUT')),12000)})]);rtdbCleaned=true}catch{/* RTDB may not be provisioned; app exclusively uses Firestore. */}finally{clearTimeout(timeout);database?.goOffline()}
    // A registration racing the reset must not be left half-initialized. Fail
    // closed if any account/profile reappeared, rather than claim success.
    const remainingAuth=await allUsers()
    const verification=await Promise.all(PLAYER_COLLECTIONS.map(async name=>[name,(await db.collection(name).limit(1).get()).size]))
    const crown=await db.collection('events').doc('coroa-de-portugal-2026').collection('participants').limit(1).get()
    if(remainingAuth.length || verification.some(([,n])=>n) || crown.size)throw Error('RESET_VERIFICATION_NOT_EMPTY')
    const summary={authDeleted:accounts.length,profilesMarked:uidSet.size,collectionsCleaned:cleaned,virtualTransactionsDeleted:virtual.length,paymentTransactionsPreserved:txSnap.size-virtual.length,eventsCleared:eventRefs.length,storageDeleted,storageWarnings,rtdbCleaned,remainingAuth:0,remainingProfiles:0,remainingRankings:0}
    await db.runTransaction(async tx=>{const snap=await tx.get(marker);if(snap.data()?.lease!==lease)throw Error('RESET_LEASE_LOST');tx.update(marker,{status:'complete',completedAt:FieldValue.serverTimestamp(),leaseUntil:0,summary})})
    console.log('[LAUNCH RESET] VERIFIED '+JSON.stringify(summary))
  }catch(error){await marker.set({status:'failed',leaseUntil:0,failedAt:FieldValue.serverTimestamp()},{merge:true}).catch(()=>{});throw error}finally{await deleteApp(app).catch(()=>{})}
}
main().catch(e=>{console.error('[LAUNCH RESET] FAILED:',e?.code||e?.message||'unknown');process.exitCode=1})
