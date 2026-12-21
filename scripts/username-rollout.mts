/**
 * Do not change production by running this implicitly.
 * 1. Deploy tested staging code and Firestore rules (feature still off).
 * 2. Inspect read-only audit and quota; freeze legacy renames while indexing.
 * 3. Seed in bounded, restartable pages, then verify every legacy name.
 * 4. Enable only after success and verified rules propagation.
 *
 * Run with a scoped Firebase Admin identity, not a copied browser token.
 */
import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { FieldPath, FieldValue, getFirestore } from 'firebase-admin/firestore'
import { legacyNames } from '../lib/username-backfill'
import { USERNAME_STATE, usernameRef } from '../lib/username-reservation'

const projectId=process.env.USERNAME_FIREBASE_PROJECT
const mode=process.argv[2]||'audit'
if(!projectId||!['audit','freeze','seed','verify','enable'].includes(mode)) throw new Error('Specify USERNAME_FIREBASE_PROJECT and a supported mode.')
if (mode!=='audit'&&process.env.USERNAME_ROLLOUT_WRITE!==projectId) throw new Error('Mutations require an explicit project match.')
const db=getFirestore(initializeApp({projectId,credential:applicationDefault()}))
const cfg=db.doc(USERNAME_STATE)
const PageLimit=100
const maxDocuments=Number(process.env.USERNAME_BACKFILL_MAX_DOCS||'1000')
if(!Number.isSafeInteger(maxDocuments)||maxDocuments<1||maxDocuments>10_000) throw new Error('Choose a bounded document cap, at most 10,000.')
let count=0
async function walk(fn:(c:'users'|'publicProfiles',d:FirebaseFirestore.QueryDocumentSnapshot)=>Promise<void>) {
  for(const collection of ['users','publicProfiles'] as const) {
    let cursor:FirebaseFirestore.QueryDocumentSnapshot|undefined
    const base=db.collection(collection).select('name','displayName','username','usernamePending','usernameChosen','usernameKey').orderBy(FieldPath.documentId()).limit(PageLimit)
    for(;;){
      const page=await (cursor?base.startAfter(cursor):base).get()
      if (count+page.size>maxDocuments) throw new Error('Document cap reached; nothing was enabled.')
      for(const doc of page.docs){++count;await fn(collection,doc)}
      if(page.size<PageLimit)break
      cursor=page.docs.at(-1)
    }
  }
}

async function main(){
  if(mode==='freeze'){
    await db.runTransaction(async tx=>{
      const state=await tx.get(cfg)
      if(state.data()?.enforce||state.data()?.ready)throw new Error('Registry is already frozen or enabled.')
      tx.set(cfg,{enforce:true,ready:false,startedAt:FieldValue.serverTimestamp()})
    })
    return console.log('Legacy names frozen. Run seed and verify before activation.')
  }
  if(mode==='audit'){
    const counts=new Map<string,Set<string>>()
    await walk(async (c,d)=>{
      for(const key of legacyNames(d.data(),c).keys) {
        const owners=counts.get(key)||new Set()
        owners.add(d.id);counts.set(key,owners)
      }
    })
    return console.log(JSON.stringify({profileDocs:count,uniqueNames:counts.size,legacyConflicts:[...counts.values()].filter(s=>s.size>1).length}))
  }
  const initial=(await cfg.get()).data()
  if(initial?.enforce!==true||initial?.ready===true) throw new Error('Expected frozen and inactive registry.')
  if(mode==='seed'){
    await walk(async (c,d)=>{
      const {primary,keys}=legacyNames(d.data(),c)
      if(!keys.length&&(c!=='users'||d.data().usernamePending))return
      // Idempotent atomic writes; existing duplicates remain undisturbed.
      const batch=db.batch()
      for(const key of keys) batch.set(usernameRef(db,key),{uids:FieldValue.arrayUnion(d.id)},{merge:true})
      if(c==='users')batch.update(d.ref,{usernameChosen:true,...(primary?{usernameKey:primary}:{})})
      await batch.commit()
    })
    return console.log('Indexed without rewriting player names.',{profileDocs:count})
  }
  await walk(async (c,d)=>{
    const {primary,keys}=legacyNames(d.data(),c)
    const data=d.data()
    if(c==='users'&&data.usernamePending!==true&&(data.usernameChosen!==true||(primary && data.usernameKey!==primary)))throw new Error('Missing private profile marker.')
    for(const key of keys) {
      const row=(await usernameRef(db,key).get()).data()
      if(!Array.isArray(row?.uids)||!row.uids.includes(d.id))throw new Error('Missing legacy name reservation.')
    }
  })
  if(mode==='enable'){
    if(process.env.USERNAME_FIRESTORE_RULES_VERIFIED!==projectId)throw new Error('Verify deployed rules before activation.')
    await db.runTransaction(async tx=>{
      const state=await tx.get(cfg)
      if(state.data()?.enforce!==true||state.data()?.ready===true)throw new Error('Registry state changed.')
      tx.update(cfg,{ready:true,verifiedAt:FieldValue.serverTimestamp(),verifiedProfiles:count})
    })
  }
  console.log(mode==='enable'?'Registry verified and enabled.':'Registry verified.',{profileDocs:count})
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Rollout failed.');process.exitCode=1})
