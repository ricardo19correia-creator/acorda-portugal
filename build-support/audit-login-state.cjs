// Production authentication audit and narrowly guarded founder provider repair.
// Reattach only the verified founder's Google provider to the already-audited
// canonical account. Never grant a new identity, change a password, merge
// profiles, or remove moderation flags. A durable journal enables safe retry.
const OWNER='ricardo19correia@gmail.com'
const MIGRATION='founder-identity-repair-2026-12-09-r1'
const norm=value=>typeof value==='string'?value.trim().toLowerCase():''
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
    const source=op.sourceUid?await auth.getUser(op.sourceUid).catch(e=>{if(e?.code==='auth/user-not-found')return null;throw e}):null
    const googleProvider=user=>user?.providerData?.find(p=>p.providerId==='google.com')
    const match=user=>norm(googleProvider(user)?.email)===OWNER
    const related=page.users.filter(u=>match(u)||norm(u.email)===OWNER||u.uid===op.sourceUid||u.uid===op.targetUid)
    const sourceGoogle=googleProvider(source)
    console.log('[AUTH AUDIT] identity topology '+JSON.stringify({sourceExists:!!source,sourceHasGoogle:!!sourceGoogle,sourceGoogleEmailPresent:!!sourceGoogle?.email,sourceGoogleMatchesOwner:match(source),sourcePrimaryMatchesOwner:norm(source?.email)===OWNER,sourceVerified:source?.emailVerified===true,ownerGoogleMatches:page.users.filter(match).length,googleAccounts:page.users.filter(u=>!!googleProvider(u)).length,related:await Promise.all(related.map(async u=>({source:u.uid===op.sourceUid,target:u.uid===op.targetUid,primaryMatchesOwner:norm(u.email)===OWNER,google:!!googleProvider(u),googleEmailMatchesOwner:match(u),emailVerified:u.emailVerified===true,...await describe(u)})))}))
  }finally{await deleteApp(app).catch(()=>{})}
}
main().catch(e=>{console.warn('[AUTH AUDIT] FAILED',typeof e?.code==='string'?e.code:'unavailable')})
