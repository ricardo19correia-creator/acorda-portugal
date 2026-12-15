// Exclusive session integration: deterministic identity and serialized Firestore, no real users.
const assert=require('node:assert/strict')
const Module=require('node:module'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const root=path.resolve(__dirname,'..'),load=Module._load
const now=Math.floor(Date.now()/1000)
const identities={
 'device-a':{uid:'alice',authTime:now-10,anonymous:false,firebase:{sign_in_provider:'password'}},
 'device-b':{uid:'alice',authTime:now,anonymous:false,firebase:{sign_in_provider:'google.com'}},
 'device-c':{uid:'bob',authTime:now,anonymous:false,firebase:{sign_in_provider:'password'}},
 'anonymous':{uid:'anon',authTime:now,anonymous:true,firebase:{sign_in_provider:'anonymous'}},
}
const data=new Map([['users/alice',{xp:267400,coins:42}],['users/bob',{xp:900}]])
const snap=p=>({exists:data.has(p),data:()=>data.get(p)})
const db={collection:c=>({doc:id=>({path:c+'/'+id,get:async()=>snap(c+'/'+id)}),where:(field,op,value)=>({get:async()=>({docs:[...data.entries()].filter(([k,v])=>k.startsWith(c+'/')&&v[field]>value).map(([k])=>snap(k))})})})}
let queue=Promise.resolve(),transactions=0,identityUnavailable=false
db.runTransaction=fn=>{
 transactions++
 const next=queue.then(async()=>{
  const writes=[]
  const result=await fn({
   get:async ref=>snap(ref.path),
   set:(ref,value,options)=>writes.push(()=>data.set(ref.path,options?.merge?{...data.get(ref.path),...value}:value)),
   update:(ref,value)=>writes.push(()=>data.set(ref.path,{...data.get(ref.path),...value})),
   delete:ref=>writes.push(()=>data.delete(ref.path)),
  })
  for(const write of writes)write()
  return result
 })
 queue=next.catch(()=>{})
 return next
}
Module._load=function(name,parent,main){
 if(name==='@/lib/firebase-admin') return {getAdminFirestore:()=>db}
 if(name==='@/lib/personal-avatar-auth') return {verifyStrictPlayerIdentity:async token=>{if(identityUnavailable)throw new Error('Temporary outage');return identities[token]||null}}
 if(name.startsWith('@/')) name=path.join(root,name.slice(2))
 return load.call(this,name,parent,main)
}
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f)
// Regression: a real password registration must not disappear from the ranking
// merely because the Auth REST provider array is empty or omitted.
const {registrationOf,isRegistered}=require('../lib/account-registration.ts')
const realPassword={localId:'new-password-player',email:'qa@example.test',passwordUpdatedAt:Date.now(),emailVerified:false}
assert.equal(registrationOf(realPassword).status,'password')
assert.equal(isRegistered(registrationOf({...realPassword,providerUserInfo:[]})),true)
assert.equal(isRegistered(registrationOf({...realPassword,disabled:true})),false)
assert.equal(isRegistered(registrationOf({...realPassword,email:undefined})),false)
assert.equal(isRegistered(registrationOf({email:'qa@example.test',providerUserInfo:[]})),false)
// Only a server-verified provider can resolve omitted Firebase metadata.
assert.equal(registrationOf({email:'qa@example.test'},'password').status,'password')
assert.equal(registrationOf({email:'qa@example.test'},'google.com').status,'google')
assert.equal(isRegistered(registrationOf(undefined,'password')),false)
assert.equal(isRegistered(registrationOf({email:'qa@example.test',disabled:true},'password')),false)
assert.equal(isRegistered(registrationOf({providerUserInfo:[]},'password')),false)
assert.equal(registrationOf({email:'qa@example.test',providerUserInfo:[{providerId:'facebook.com'}]},'password').status,'federated')
assert.equal(registrationOf({...realPassword,providerUserInfo:[{providerId:'facebook.com'}]}).status,'federated')
assert.equal(registrationOf({providerUserInfo:[{providerId:'facebook.com',email:'qa@example.test'}]}).status,'federated')
assert.equal(registrationOf({providerUserInfo:[{providerId:'google.com',email:'qa@example.test'}]}).status,'google')
assert.equal(isRegistered(registrationOf({email:'qa@example.test',providerUserInfo:[{providerId:'anonymous'}]})),false)
assert.equal(isRegistered(registrationOf({email:'qa@example.test',providerUserInfo:[{providerId:'custom'}]})),false)
assert.equal(isRegistered(registrationOf({providerUserInfo:[{providerId:'facebook.com'}]})),false)
assert.equal(isRegistered(registrationOf({email:'qa@example.test',disabled:true,providerUserInfo:[{providerId:'facebook.com'}]})),false)
assert.equal(isRegistered(registrationOf({providerUserInfo:[{providerId:'facebook.com',email:'a@example.test'},{providerId:'google.com',email:'b@example.test'}]})),false)
assert.equal(registrationOf({email:'qa@example.test',providerUserInfo:[{providerId:'google.com'}]}).status,'google')
assert.equal(registrationOf({email:'qa@example.test',providerUserInfo:[{providerId:'password'}]}).status,'password')
const {POST}=require('../app/api/session/route.ts')
const {verifyPlayerSession,SESSION_COOKIE}=require('../lib/exclusive-session.ts')
const {GET:presenceGET,POST:presencePOST}=require('../app/api/presence/route.ts')
const {OFFLINE_TTL_MS,filterActiveRealPlayers}=require('../lib/presence-core.ts')
async function heartbeat(token,cookie,seq,action='heartbeat',extra={}){
 return presencePOST(new Request('https://acordaportugal.pt/api/presence',{method:'POST',headers:{...(token?{authorization:'Bearer '+token}:{}),...(cookie?{cookie}:{}),'content-type':'application/json'},body:JSON.stringify({action,source:'tab-a',seq,activity:'playing',...extra})}))
}
const presence=async()=>await (await presenceGET()).json()

function request(token,cookie,action,recovery){
 return new Request('https://acordaportugal.pt/api/session',{method:'POST',headers:{...(token?{authorization:'Bearer '+token}:{}),...(cookie?{cookie}:{}),'content-type':'application/json'},body:JSON.stringify({action,deviceId:token,recovery})})
}
async function call(token,cookie,action,recovery){const response=await POST(request(token,cookie,action,recovery));return {status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie')}}
;(async()=>{
 assert.equal((await call(null,null,'restore')).status,401)
 assert.equal((await call('fake',null,'claim')).status,401)
 assert.equal((await call('anonymous',null,'claim')).status,401)
 const a=await call('device-a',null,'restore')
 assert.equal(a.status,200);assert.ok(a.cookie.includes('HttpOnly'));assert.ok(a.cookie.includes('Secure'));assert.ok(a.cookie.includes('SameSite=lax'))
 const cookieA=a.cookie.split(';')[0]
 assert.equal(a.body.secret,undefined);assert.equal(data.get('users/alice').xp,267400)
 assert.notEqual(data.get('playerSessions/alice').secretHash,cookieA.split('=')[1])
 assert.equal((await call('device-a',cookieA,'restore')).body.sessionId,a.body.sessionId)
 assert.equal((await verifyPlayerSession(request('device-a',cookieA,'status'))).uid,'alice')
 // Existing cookie-authenticated users enroll the device recovery key.
 const recoveryA='a'.repeat(64), recoveryB='b'.repeat(64)
 const enrollment=await call('device-a',cookieA,'restore',recoveryA)
 assert.equal(enrollment.status,200);assert.equal(enrollment.body.sessionId,a.body.sessionId)
 assert.notEqual(data.get('playerSessions/alice').recoveryHash,recoveryA)
 assert.equal((await call('device-a',null,'restore','c'.repeat(64))).status,409)
 assert.equal((await call('device-a',null,'restore')).status,409)
 assert.equal((await call('device-b',null,'restore',recoveryA)).status,409,'A different auth_time cannot recover an old lease')
 const repeatedClaim=await call('device-a',null,'claim',recoveryA)
 assert.equal(repeatedClaim.status,200,'A retry after a lost response must recover the same lease')
 assert.equal(repeatedClaim.body.sessionId,a.body.sessionId)
 assert.equal((await call('device-a',null,'claim','c'.repeat(64))).status,409,'An unrelated device cannot use the same old authentication')
 data.set('users/alice',{...data.get('users/alice'),exclusiveSessionId:'stale-public-marker'})
 const recovered=await call('device-a',null,'restore',recoveryA)
 assert.equal(recovered.status,200);assert.equal(recovered.body.sessionId,a.body.sessionId)
 assert.equal(data.get('users/alice').exclusiveSessionId,a.body.sessionId,'Recovery repairs a stale public marker')
 const recoveredCookie=recovered.cookie.split(';')[0]
 assert.notEqual(recoveredCookie,cookieA)
 assert.equal(await verifyPlayerSession(request('device-a',cookieA,'status')),null)
 assert.equal((await verifyPlayerSession(request('device-a',recoveredCookie,'status'))).uid,'alice')
 const priorTransactions=transactions
 assert.equal((await call('device-a',recoveredCookie,'status')).status,200)
 assert.equal(transactions,priorTransactions,'Periodic status must be a read only')
 identityUnavailable=true
 const outage=await call('device-a',recoveredCookie,'status')
 assert.equal(outage.status,503);assert.equal(outage.body.code,'SESSION_UNAVAILABLE')
 identityUnavailable=false
 assert.equal((await call('device-a',recoveredCookie,'status')).body.sessionId,a.body.sessionId,'Recovery preserves the original lease')
 assert.equal(data.get('users/alice').xp,267400)

 assert.equal((await call('device-b',null,'restore')).status,409)
 assert.equal((await heartbeat(null,null,1)).status,401)
 assert.equal((await heartbeat('device-a',recoveredCookie,1)).status,200)
 let active=await presence()
 assert.equal(active.humanOnline,1);assert.equal(active.players[0].activity,'playing')
 assert.equal(filterActiveRealPlayers(active.players,undefined,active.serverNow+OFFLINE_TTL_MS+1).humanOnline,0)
 // A legacy document, even claiming online and with a future timestamp, must never count.
 data.set('publicPresence/ghost',{userId:'ghost',online:true,isOnline:true,lastSeen:Date.now()+1000000,expiresAt:Date.now()+2000000})
 assert.equal((await presence()).humanOnline,1)
 assert.equal((await heartbeat('device-a',recoveredCookie,3,'offline')).status,200)
 assert.equal((await heartbeat('device-a',recoveredCookie,2)).status,200)
 assert.equal((await presence()).humanOnline,0,'Late heartbeat cannot undo a more recent offline')
 assert.equal((await heartbeat('device-a',recoveredCookie,4)).status,200)
 const b=await call('device-b',null,'claim',recoveryB)
 const cookieB=b.cookie.split(';')[0]
 assert.equal(b.status,200);assert.notEqual(b.body.sessionId,a.body.sessionId);assert.equal(data.get('users/alice').exclusiveSessionId,b.body.sessionId)
 assert.equal((await presence()).humanOnline,0,'Transfer must revoke old device presence immediately')
 assert.equal((await heartbeat('device-a',recoveredCookie,5)).status,409)
 assert.equal((await heartbeat('device-b',cookieB,1)).status,200)
 assert.equal((await presence()).humanOnline,1)
 assert.equal(await verifyPlayerSession(request('device-a',recoveredCookie,'status')),null)
 assert.equal((await call('device-a',recoveredCookie,'status')).status,409)
 assert.equal((await call('device-a',recoveredCookie,'restore')).status,409)
 assert.equal((await call('device-a',null,'restore',recoveryA)).status,409,'A revoked device cannot recover')
 assert.equal((await call('device-a',recoveredCookie,'claim')).status,409)
 assert.equal((await call('device-a',recoveredCookie,'logout')).body.closed,false)
 assert.equal((await call('device-b',cookieB,'status')).status,200)
 assert.equal(await verifyPlayerSession(request('device-b',SESSION_COOKIE+'='+b.body.sessionId,'status')),null)
 const c=await call('device-c',null,'claim')
 assert.equal(c.status,200);assert.equal(await verifyPlayerSession(request('device-c',cookieB,'status')),null)
 assert.equal((await call('device-b',cookieB,'logout')).body.closed,true)
 assert.equal((await presence()).humanOnline,0,'Logged out account is absent')
 assert.equal((await heartbeat('device-b',cookieB,2)).status,409)
 assert.equal((await presence()).humanOnline,0,'Zombie heartbeat rejected')
 assert.equal((await call('device-b',cookieB,'restore')).status,409)
 assert.equal((await call('device-b',null,'restore',recoveryB)).status,409,'Explicit logout revokes recovery')
 assert.equal((await call('device-a',recoveredCookie,'restore')).status,409)
 assert.equal(data.get('users/alice').xp,267400);assert.equal(data.get('users/alice').coins,42)
 assert.equal((await call('device-c',c.cookie.split(';')[0],'status')).status,200)
 // New registrations and genuine deletion/ban boundaries.
 identities['new-google']={uid:'new-player',authTime:now,anonymous:false,emailVerified:true,firebase:{sign_in_provider:'google.com'}}
 const newGoogle = await call('new-google',null,'claim','d'.repeat(64))
 assert.equal(newGoogle.status,200)
 assert.equal(data.get('users/new-player').uid,'new-player')
 assert.equal(data.get('users/new-player').xp,0)
 assert.equal(data.get('users/new-player').exclusiveSessionId,newGoogle.body.sessionId)
 assert.equal(data.get('publicProfiles/new-player').xp,0)
 assert.equal(data.get('playerSessions/new-player').verifiedProvider,'google.com')
 assert.equal(data.get('users/new-player').districtLocked,false)
 data.set('users/new-player',{...data.get('users/new-player'),xp:300,coins:99})
 assert.equal((await call('new-google',newGoogle.cookie.split(';')[0],'restore','d'.repeat(64))).status,200)
 assert.equal(data.get('users/new-player').xp,300)
 assert.equal(data.get('users/new-player').coins,99)
 // Previously interrupted registration: existing verified lease but no profile.
 identities['incomplete']={uid:'incomplete-player',authTime:now,anonymous:false,emailVerified:true,firebase:{sign_in_provider:'password'}}
 const incomplete = await call('incomplete',null,'claim','f'.repeat(64))
 assert.equal(incomplete.status,200)
 assert.equal(data.get('playerSessions/incomplete-player').verifiedProvider,'password')
 data.delete('users/incomplete-player')
 data.delete('publicProfiles/incomplete-player')
 assert.equal((await call('incomplete',incomplete.cookie.split(';')[0],'restore','f'.repeat(64))).status,200)
 assert.equal(data.get('users/incomplete-player').xp,0)
 // A public profile with prior progress must never be replaced with defaults.
 identities['orphan']={uid:'orphan-player',authTime:now,anonymous:false,emailVerified:true,firebase:{sign_in_provider:'google.com'}}
 data.set('publicProfiles/orphan-player',{xp:800})
 assert.equal((await call('orphan',null,'claim')).status,503)
 assert.equal(data.get('publicProfiles/orphan-player').xp,800)
 assert.equal(data.has('users/orphan-player'),false)
 identities['old-reset']={uid:'reset-player',authTime:now,anonymous:false,emailVerified:true,firebase:{sign_in_provider:'google.com'}}
 data.set('users/reset-player',{xp:123,coins:77})
 data.set('deleted_accounts/reset-player',{uid:'reset-player',status:'DELETED',reason:'launch-reset',deletedAt:{toMillis:()=> (now-3600)*1000}})
 assert.equal((await call('old-reset',null,'restore')).status,409)
 assert.equal((await call('old-reset',null,'claim','e'.repeat(64))).status,200)
 assert.equal(data.has('deleted_accounts/reset-player'),false)
 assert.equal(data.get('users/reset-player').xp,123)
 identities['merged']={uid:'merged-player',authTime:now,anonymous:false,emailVerified:true,firebase:{sign_in_provider:'google.com'}}
 data.set('users/merged-player',{suspended:true})
 data.set('deleted_accounts/merged-player',{uid:'merged-player',status:'MERGED'})
 data.set('playerSessions/merged-player',{isActive:false,adminBlocked:true})
 assert.equal((await call('merged',null,'claim')).status,409)
 assert.equal(data.has('deleted_accounts/merged-player'),true)
 identities['permanent']={uid:'deleted-player',authTime:now,anonymous:false,emailVerified:true,firebase:{sign_in_provider:'google.com'}}
 data.set('deleted_accounts/deleted-player',{uid:'deleted-player',status:'DELETED'})
 assert.equal((await call('permanent',null,'claim')).status,409)
 identities['reset-without-profile']={uid:'missing-player',authTime:now,anonymous:false,emailVerified:true,firebase:{sign_in_provider:'google.com'}}
 data.set('deleted_accounts/missing-player',{uid:'missing-player',status:'DELETED',reason:'launch-reset',deletedAt:{toMillis:()=> (now-3600)*1000}})
 assert.equal((await call('reset-without-profile',null,'claim')).status,409)
 assert.equal(data.has('deleted_accounts/missing-player'),true)
 console.log('PASS: new Google account, legacy reset recovery, preserved profile, merged and permanent deletion safeguards')
 console.log('PASS: login, migration, same-device restore, transfer, old-device refusal, logout tombstone, account isolation, XP/coins preserved, presence expiry, offline ordering, logout/handoff invalidation and legacy ghosts rejected')
})().catch(err=>{console.error(err);process.exitCode=1})
