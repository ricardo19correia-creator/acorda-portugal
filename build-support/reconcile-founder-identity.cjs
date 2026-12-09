// One-time, production-only founder identity reconciliation. No credentials or player data are logged.
const assert=require('node:assert/strict')
const PROJECT='desafio-nacional-5fe71'
const OWNER='ricardo19correia@gmail.com'
const ORIGINAL='Riky Moreira'
const DISTRICT='Vila Real'
const HISTORICAL='A4tBQnNi8ySw2lYUI7rlxAo2bKE2'
const ID='founder-identity-repair-2026-12-09-r1'
const RESET='launch-reset-2026-12-08-r1'
const norm=v=>typeof v==='string'?v.trim().toLowerCase():''
const validUid=v=>typeof v==='string'&&/^[\w-]{1,128}$/.test(v)
const plain=v=>v&&Object.getPrototypeOf(v)===Object.prototype
const num=v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:null
const firstNum=(values)=>values.map(num).find(v=>v!==null)??0
const aliases=['acordas','acorda','acordasVirtuais','virtualAcordas','coins','euros','moedas','moeda','saldo','balance','virtualMoney','walletBalance']
const balance=p=>firstNum([...aliases.map(k=>p[k]),...aliases.map(k=>p.wallet?.[k])])
const xp=p=>firstNum([p.xp,p.totalXp,p.experience,p.stats?.totalXp,p['stats.totalXp'],p.stats?.xp])
const hasName=p=>norm(p.displayName||p.name)===norm(ORIGINAL)
const district=p=>norm(p.district||p.region||p.representedDistrict)
const isOriginal=p=>hasName(p)&&district(p)===norm(DISTRICT)&&!p.mergedIntoUid&&!p.isNpc&&!p.isBot&&(!p.playerType||p.playerType==='human')
const combine=(a,b)=>{
  if(Array.isArray(a)&&Array.isArray(b)&&[...a,...b].every(v=>typeof v==='string'))return [...new Set([...a,...b])]
  if(plain(a)&&plain(b)){const r={...a};for(const [k,v] of Object.entries(b))r[k]=Object.hasOwn(r,k)?combine(r[k],v):v;return r}
  if(num(a)!==null&&num(b)!==null)return Math.max(a,b)
  return a??b
}
function provenSource(uid,record,trusted) {
  const emails=[record?.email,...(record?.providerData||[]).map(p=>p.email)].map(norm).filter(Boolean)
  if(emails.some(e=>e!==OWNER))return false
  return Boolean(record?.emailVerified&&norm(record.email)===OWNER)||trusted.has(uid)
}
function test(){
  assert.equal(provenSource('a',{email:'unrelated@example.com',emailVerified:true},new Set(['a'])),false)
  assert.equal(provenSource('a',null,new Set()),false)
  assert.equal(provenSource('a',null,new Set(['a'])),true)
  assert.equal(provenSource('a',{email:OWNER,emailVerified:true},new Set()),true)
  assert.equal(isOriginal({name:ORIGINAL,district:DISTRICT}),true)
  assert.equal(isOriginal({name:ORIGINAL,district:'Lisboa'}),false)
  assert.deepEqual(combine({avatars:['a'],utilities:{hints:1}},{avatars:['a','b'],utilities:{hints:3}}),{avatars:['a','b'],utilities:{hints:3}})
  assert.equal(balance({acordas:4000000,coins:0}),4000000)
  assert.equal(xp({xp:0,totalXp:1596}),0)
}
test()
async function main(){
  if(process.env.VERCEL_ENV!=='production')return
  const projectId=process.env.FIREBASE_PROJECT_ID||process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  if(projectId!==PROJECT||!process.env.FIREBASE_CLIENT_EMAIL||!process.env.FIREBASE_PRIVATE_KEY){console.log('[FOUNDER REPAIR] BLOCKED_CONFIG');return}
  const {initializeApp,cert,deleteApp}=require('firebase-admin/app')
  const {getFirestore,FieldValue}=require('firebase-admin/firestore')
  const {getAuth}=require('firebase-admin/auth')
  let privateKey=process.env.FIREBASE_PRIVATE_KEY.trim().replace(/^"|"$/g,'').replace(/\\n/g,'\n')
  if(!privateKey.includes('BEGIN PRIVATE KEY'))privateKey=Buffer.from(privateKey,'base64').toString('utf8')
  const app=initializeApp({projectId,credential:cert({projectId,clientEmail:process.env.FIREBASE_CLIENT_EMAIL,privateKey})})
  try{
    const db=getFirestore(app),auth=getAuth(app)
    const marker=db.collection('launchOperations').doc(ID)
    const prior=await marker.get()
    if(prior.exists){console.log('[FOUNDER REPAIR] '+(prior.data()?.status==='complete'?'ALREADY_COMPLETE':'ALREADY_REVIEWED'));return}
    const stop=async reason=>{await db.runTransaction(async tx=>{if(!(await tx.get(marker)).exists)tx.create(marker,{status:'blocked',reason,reviewedAt:FieldValue.serverTimestamp()})});console.log('[FOUNDER REPAIR] BLOCKED_'+reason)}
    const owner=await auth.getUserByEmail(OWNER).catch(e=>{if(e?.code==='auth/user-not-found')return null;throw e})
    if(!owner||owner.disabled||!owner.emailVerified||norm(owner.email)!==OWNER)return stop('OWNER_NOT_VERIFIED')
    const uid=owner.uid
    const [reset,audit,target,profiles1,profiles2]=await Promise.all([
      db.collection('launchOperations').doc(RESET).get(),
      db.collection('adminAuditLogs').doc('founder_balance_restore_20261209').get(),
      db.collection('users').doc(uid).get(),
      db.collection('users').where('displayName','==',ORIGINAL).limit(10).get(),
      db.collection('users').where('name','==',ORIGINAL).limit(10).get(),
    ])
    if(!target.exists)return stop('OWNER_PROFILE_MISSING')
    const t=target.data()
    if(t.mergedIntoUid||t.banned||t.suspended||![norm(ORIGINAL),'ricardo19correia','ricardo moreira'].includes(norm(t.displayName||t.name)))return stop('OWNER_PROFILE_CONFLICT')
    if(district(t)&&district(t)!==norm(DISTRICT)&&district(t)!=='portugal')return stop('OWNER_DISTRICT_CONFLICT')
    const trusted=new Set([HISTORICAL])
    const resetData=reset.data(),auditData=audit.data()
    if(resetData?.status==='complete'&&norm(resetData.ownerEmail)===OWNER&&validUid(resetData.creditClaimedBy))trusted.add(resetData.creditClaimedBy)
    if(auditData?.status==='SUCCESS'&&norm(auditData.adminEmail)===OWNER&&auditData.adminUid===auditData.entityId&&validUid(auditData.adminUid))trusted.add(auditData.adminUid)
    const candidates=[...new Map([...profiles1.docs,...profiles2.docs].map(d=>[d.id,d])).values()].filter(d=>d.id!==uid&&isOriginal(d.data()))
    if(profiles1.size>=10||profiles2.size>=10||candidates.length!==1)return stop('ORIGINAL_NOT_UNIQUE')
    const source=candidates[0],sourceUid=source.id
    const oldAuth=await auth.getUser(sourceUid).catch(e=>{if(e?.code==='auth/user-not-found')return null;throw e})
    if(!provenSource(sourceUid,oldAuth,trusted))return stop('ORIGINAL_OWNERSHIP_UNPROVEN')
    const refs={target:target.ref,source:source.ref,targetPublic:db.collection('publicProfiles').doc(uid),sourcePublic:db.collection('publicProfiles').doc(sourceUid),targetDeleted:db.collection('deleted_accounts').doc(uid),sourceDeleted:db.collection('deleted_accounts').doc(sourceUid)}
    const outcome=await db.runTransaction(async tx=>{
      const [m,td,sd,tp,sp,tdel,sdel]=await Promise.all([tx.get(marker),tx.get(refs.target),tx.get(refs.source),tx.get(refs.targetPublic),tx.get(refs.sourcePublic),tx.get(refs.targetDeleted),tx.get(refs.sourceDeleted)])
      if(m.exists)return 'ALREADY_REVIEWED'
      if(!td.exists||!sd.exists||tdel.exists||sdel.exists||!isOriginal(sd.data()))return 'BLOCKED_PROFILE_CHANGED'
      if(!td.updateTime.isEqual(target.updateTime)||!sd.updateTime.isEqual(source.updateTime))return 'BLOCKED_PROFILE_CHANGED'
      const a=td.data(),b=sd.data(),oldPublic=sp.data()||{},currentPublic=tp.data()||{}
      // Do not guess how to sum two overlapping histories. Preserve the larger canonical total and both original records.
      const totalXp=Math.max(xp(a),xp(b)),coins=Math.max(balance(a),balance(b),4000000)
      const level=totalXp===xp(b)?(num(b.level)||1):(num(a.level)||1)
      const now=FieldValue.serverTimestamp()
      const patch={uid,email:OWNER,name:ORIGINAL,displayName:ORIGINAL,district:DISTRICT,region:DISTRICT,districtLocked:true,xp:totalXp,totalXp,level,updatedAt:now,founderReconciledFrom:sourceUid}
      for(const k of ['city','representedCity','representedDistrict','photoURL','avatar','avatarId','equippedAvatar','equippedFrame','equippedTitle','equippedTitleId','title','equipped'])if(b[k]!=null)patch[k]=b[k]
      for(const k of ['inventory','consumables','powerUps','unlockedAvatars','unlockedFrames','unlockedArenas','ownedTitleIds','unlockedAchievements','claimedAchievements','badges','stats'])if(a[k]!=null||b[k]!=null)patch[k]=combine(a[k],b[k])
      patch.stats={...(plain(patch.stats)?patch.stats:{}),totalXp}
      for(const k of ['wins','wins1v1','losses','losses1v1','gamesPlayed','correctAnswers','totalQuestions','rating','competitionRating','elo'])if(num(a[k])!==null||num(b[k])!==null)patch[k]=Math.max(num(a[k])||0,num(b[k])||0)
      for(const k of aliases)if(k in a||k in b||['coins','acordas','euros','moedas','balance'].includes(k))patch[k]=coins
      if(plain(a.wallet)||plain(b.wallet)){patch.wallet={...b.wallet,...a.wallet};for(const k of aliases)if(k in patch.wallet)patch.wallet[k]=coins}
      const pub={uid,name:ORIGINAL,displayName:ORIGINAL,district:DISTRICT,region:DISTRICT,xp:totalXp,level,updatedAt:now,email:FieldValue.delete()}
      for(const k of ['city','photoURL','avatar','avatarId','equippedAvatar','equippedFrame','equippedTitle','equippedTitleId','title','equipped','wins1v1','losses1v1','gamesPlayed','rating']){const v=patch[k]??oldPublic[k]??currentPublic[k];if(v!=null)pub[k]=v}
      // Keep both original private snapshots, source history and transactions; never delete an Auth user.
      tx.create(db.collection('founderIdentityArchives').doc(ID),{sourceUid,targetUid:uid,sourceProfile:b,targetProfile:a,sourcePublic:oldPublic,targetPublic:currentPublic,createdAt:now})
      tx.set(refs.target,patch,{merge:true})
      tx.set(refs.targetPublic,pub,{merge:true})
      tx.set(refs.source,{mergedIntoUid:uid,accountStatus:'MERGED',suspended:true,updatedAt:now},{merge:true})
      tx.delete(refs.sourcePublic)
      tx.set(refs.sourceDeleted,{uid:sourceUid,status:'MERGED',reason:ID,mergedIntoUid:uid,deletedAt:now})
      tx.set(db.collection('playerSessions').doc(sourceUid),{isActive:false,adminBlocked:true},{merge:true})
      for(const col of ['publicPresence','verifiedPlayerPresence'])tx.delete(db.collection(col).doc(sourceUid))
      // Audit exactly once, including any balance delta; no duplicate founder credit receipt.
      tx.create(db.collection('adminAuditLogs').doc(ID),{id:ID,adminUid:uid,adminEmail:OWNER,action:'FOUNDER_IDENTITY_RECONCILIATION',entity:'USER',entityId:uid,status:'SUCCESS',timestamp:new Date().toISOString(),previousValue:{sourceUid,sourceXp:xp(b),targetXp:xp(a),sourceBalance:balance(b),targetBalance:balance(a)},newValue:{xp:totalXp,coins}})
      tx.create(marker,{status:'complete',sourceUid,targetUid:uid,xp:totalXp,coins,completedAt:now})
      return 'COMPLETE'
    })
    if(outcome==='COMPLETE'){
      const [p,s,pub]=await Promise.all([refs.target.get(),refs.sourceDeleted.get(),refs.sourcePublic.get()])
      if(!p.exists||!s.exists||pub.exists||p.data().displayName!==ORIGINAL)throw Error('POSTCHECK')
      console.log('[FOUNDER REPAIR] COMPLETE_VERIFIED')
    }else console.log('[FOUNDER REPAIR] '+outcome)
  }finally{await deleteApp(app).catch(()=>{})}
}
main().catch(e=>{console.error('[FOUNDER REPAIR] ERROR',typeof e?.code==='string'?e.code:'INTERNAL');process.exitCode=1})
