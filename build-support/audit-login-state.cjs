// Production authentication audit and narrowly guarded founder provider repair.
// Reattach only the verified founder's Google provider to the already-audited
// canonical account. Never grant a new identity, change a password, merge
// profiles, or remove moderation flags. A durable journal enables safe retry.
const OWNER='ricardo19correia@gmail.com'
const MIGRATION='founder-identity-repair-2026-12-09-r1'
const norm=value=>typeof value==='string'?value.trim().toLowerCase():''
async function repairFounderProvider(db,auth,owner,op){
  const stop=reason=>console.log('[AUTH REPAIR] '+reason)
  if(!owner||owner.disabled||!owner.emailVerified||norm(owner.email)!==OWNER||op.status!=='complete'||op.targetUid!==owner.uid||!op.sourceUid||op.sourceUid===owner.uid)return stop('PRECONDITIONS_NOT_MET')
  const [sourceProfile,targetProfile,sourceDeleted,targetDeleted,sourceLease,targetLease,archive]=await Promise.all([
    db.collection('users').doc(op.sourceUid).get(),db.collection('users').doc(owner.uid).get(),
    db.collection('deleted_accounts').doc(op.sourceUid).get(),db.collection('deleted_accounts').doc(owner.uid).get(),
    db.collection('playerSessions').doc(op.sourceUid).get(),db.collection('playerSessions').doc(owner.uid).get(),
    db.collection('founderIdentityArchives').doc(MIGRATION).get()
  ])
  const sp=sourceProfile.data()||{},tp=targetProfile.data()||{},sd=sourceDeleted.data()||{},ar=archive.data()||{}
  if(!sourceProfile.exists||!targetProfile.exists||targetDeleted.exists||sp.banned===true||sp.accountStatus!=='MERGED'||sp.mergedIntoUid!==owner.uid||sp.suspended!==true||sd.reason!==MIGRATION||sd.status!=='MERGED'||sd.mergedIntoUid!==owner.uid||sourceLease.data()?.adminBlocked!==true||targetLease.data()?.adminBlocked===true||tp.banned===true||tp.suspended===true||tp.mergedIntoUid||ar.sourceUid!==op.sourceUid||ar.targetUid!==owner.uid)return stop('MIGRATION_PROOF_MISMATCH')
  const source=await auth.getUser(op.sourceUid).catch(e=>{if(e?.code==='auth/user-not-found')return null;throw e})
  if(!source||source.disabled)return stop('SOURCE_AUTH_UNAVAILABLE')
  const journal=db.collection('launchOperations').doc('founder-google-provider-link-2026-12-11-r1')
  let saved=(await journal.get()).data()
  const currentTarget=await auth.getUser(owner.uid)
  const targetGoogle=currentTarget.providerData.find(p=>p.providerId==='google.com')
  const sourceGoogle=source.providerData.find(p=>p.providerId==='google.com')
  if(targetGoogle){
    if(norm(targetGoogle.email)!==OWNER)return stop('TARGET_GOOGLE_CONFLICT')
    if(saved?.status==='pending'&&saved.providerUid===targetGoogle.uid&&saved.sourceUid===source.uid&&saved.targetUid===owner.uid){
      await auth.revokeRefreshTokens(source.uid)
      await journal.update({status:'complete',completedAt:new Date()})
      return stop('VERIFIED_REATTACHED')
    }
    return stop('GOOGLE_ALREADY_LINKED')
  }
  if(!saved){
    if(!sourceGoogle||norm(sourceGoogle.email)!==OWNER||!sourceGoogle.uid)return stop('SOURCE_GOOGLE_OWNERSHIP_NOT_PROVEN')
    const binding=await auth.getUserByProviderUid('google.com',sourceGoogle.uid)
    if(binding.uid!==source.uid)return stop('SOURCE_PROVIDER_MISMATCH')
    // No password or OAuth credential is stored; the provider ID is private.
    const record={status:'pending',sourceUid:source.uid,targetUid:owner.uid,providerUid:sourceGoogle.uid,createdAt:new Date()}
    await db.runTransaction(async tx=>{if((await tx.get(journal)).exists)throw Error('REPAIR_CONCURRENT');tx.create(journal,record)})
    saved=record
  }
  if(saved.status!=='pending'||saved.sourceUid!==source.uid||saved.targetUid!==owner.uid||typeof saved.providerUid!=='string'||!saved.providerUid)return stop('JOURNAL_MISMATCH')
  if(sourceGoogle&&(sourceGoogle.uid!==saved.providerUid||norm(sourceGoogle.email)!==OWNER))return stop('SOURCE_CHANGED')
  const provider={providerId:'google.com',uid:saved.providerUid,email:OWNER}
  const lookup=async()=>auth.getUserByProviderUid('google.com',saved.providerUid).catch(e=>{if(e?.code==='auth/user-not-found')return null;throw e})
  const binding=await lookup()
  if(binding&&binding.uid!==source.uid&&binding.uid!==owner.uid)return stop('GOOGLE_BOUND_TO_DIFFERENT_ACCOUNT')
  try{
    if(binding?.uid===source.uid){
      await auth.updateUser(source.uid,{providersToUnlink:['google.com']})
    }
    const afterUnlink=await lookup()
    if(afterUnlink&&afterUnlink.uid!==owner.uid)throw Error('PROVIDER_BINDING_CHANGED')
    if(!afterUnlink)await auth.updateUser(owner.uid,{providerToLink:provider})
    const verified=await lookup()
    if(!verified||verified.uid!==owner.uid||!verified.providerData.some(p=>p.providerId==='google.com'&&p.uid===saved.providerUid&&norm(p.email)===OWNER))throw Error('TARGET_BINDING_NOT_VERIFIED')
  }catch(e){
    // If the provider is still unbound, restore the original binding. Never
    // detach a provider now owned by a different account.
    try{if(!(await lookup()))await auth.updateUser(source.uid,{providerToLink:provider})}catch{}
    return stop('TRANSFER_NOT_CONFIRMED')
  }
  await auth.revokeRefreshTokens(source.uid)
  await journal.update({status:'complete',completedAt:new Date()})
  stop('VERIFIED_REATTACHED')
}

async function main() {
  if(process.env.VERCEL_ENV!=='production')return
  const projectId=process.env.FIREBASE_PROJECT_ID||process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  if(projectId!=='desafio-nacional-5fe71'||!process.env.FIREBASE_CLIENT_EMAIL||!process.env.FIREBASE_PRIVATE_KEY){console.log('[AUTH AUDIT] CONFIG_UNAVAILABLE');return}
  const {initializeApp,cert,deleteApp}=require('firebase-admin/app')
  const {getAuth}=require('firebase-admin/auth')
  const {getFirestore}=require('firebase-admin/firestore')
  let privateKey=process.env.FIREBASE_PRIVATE_KEY.trim().replace(/^"|"$/g,'').replace(/\\n/g,'\n')
  if(!privateKey.includes('BEGIN PRIVATE KEY'))privateKey=Buffer.from(privateKey,'base64').toString('utf8')
  const app=initializeApp({projectId,credential:cert({projectId,clientEmail:process.env.FIREBASE_CLIENT_EMAIL,privateKey})})
  try {
    const db=getFirestore(app),auth=getAuth(app)
    const page=await auth.listUsers(500)
    const summary={checked:page.users.length,partial:!!page.pageToken,disabled:0,adminBlocked:0,banned:0,suspended:0,launchReset:0,merged:0,otherDeleted:0,missingProfile:0}
    const describe=async user=>{
      const [p,s,d]=await Promise.all(['users','playerSessions','deleted_accounts'].map(c=>db.collection(c).doc(user.uid).get()))
      const profile=p.data()||{},session=s.data()||{},marker=d.data()||{}
      return {disabled:user.disabled===true,adminBlocked:session.adminBlocked===true,banned:profile.banned===true,suspended:profile.suspended===true,launchReset:d.exists&&marker.reason==='launch-reset',merged:d.exists&&marker.status==='MERGED',otherDeleted:d.exists&&marker.reason!=='launch-reset'&&marker.status!=='MERGED',missingProfile:!p.exists}
    }
    for(let i=0;i<page.users.length;i+=20){
      const flags=await Promise.all(page.users.slice(i,i+20).map(describe))
      for(const row of flags)for(const [k,v] of Object.entries(row))if(v)summary[k]++
    }
    console.log('[AUTH AUDIT] aggregate '+JSON.stringify(summary))
    const owner=await auth.getUserByEmail('ricardo19correia@gmail.com').catch(e=>{if(e?.code==='auth/user-not-found')return null;throw e})
    const operation=await db.collection('launchOperations').doc('founder-identity-repair-2026-12-09-r1').get()
    const op=operation.data()||{}
    console.log('[AUTH AUDIT] founder '+JSON.stringify({exists:!!owner,verified:owner?.emailVerified===true,google:owner?.providerData?.some(p=>p.providerId==='google.com')===true,isMigrationSource:!!owner&&owner.uid===op.sourceUid,isMigrationTarget:!!owner&&owner.uid===op.targetUid,migrationComplete:op.status==='complete',...(owner?await describe(owner):{})}))
    await repairFounderProvider(db,auth,owner,op)
  }finally{await deleteApp(app).catch(()=>{})}
}
main().catch(e=>{console.warn('[AUTH AUDIT] FAILED',typeof e?.code==='string'?e.code:'unavailable')})
