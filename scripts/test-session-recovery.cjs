/** Isolated tests: no production credentials, real accounts, or network calls. */
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const root=path.resolve(__dirname,'..')
function load(file,dependencies={}) {
  const code=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const module={exports:{}}
  new Function('require','exports','module',code)(name=>name in dependencies?dependencies[name]:require(name),module.exports,module)
  return module.exports
}
const recovery=load('lib/session-recovery.ts')
const auth={currentUser:null}
const browserStorage=()=>({getItem:()=>null,setItem:()=>{},removeItem:()=>{}})
global.window={location:{protocol:'https:'},dispatchEvent:()=>true}
global.sessionStorage=browserStorage();global.localStorage=browserStorage()
Object.defineProperty(global,'navigator',{value:{userAgent:'Mozilla Android Chrome',onLine:true},configurable:true})
const manager=load('lib/session-manager.ts',{'@/lib/firebase':{auth},'@/lib/session-recovery':recovery,'@/lib/presence-core':{PRESENCE_SESSION_ENDED:'session-ended'}})
const verifier=load('lib/personal-avatar-auth.ts',{'@/lib/firebase-admin':{getAdminCredentials:()=>({projectId:'test-project'})}})
const originalFetch=global.fetch
const now=Math.floor(Date.now()/1000), encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url')
const token=encode({alg:'RS256',kid:'test'})+'.'+encode({aud:'test-project',iss:'https://securetoken.google.com/test-project',sub:'test-user',exp:now+3600,iat:now,auth_time:now-10,firebase:{sign_in_provider:'password'}})+'.signature'
const good=()=>Response.json({users:[{localId:'test-user',displayName:'Test Player',validSince:String(now-20)}]})
const bad=code=>Response.json({error:{message:code}},{status:400})
;(async()=>{
  // The maximum age never exceeds the old 10s polling + 12s timeout window.
  assert.equal(recovery.sessionConfirmationRemaining(1000,1000),20000)
  assert.equal(recovery.sessionConfirmationRemaining(1000,21000),0)
  assert.equal(recovery.sessionConfirmationRemaining(0,2000),0)
  assert.equal(recovery.sessionConfirmationRemaining(1000,999),0)
  assert.equal(recovery.SESSION_NOTICE_DELAY_MS,3000)
  assert.equal(recovery.shouldCheckSessionOnForeground(1000,false,10999),false)
  assert.equal(recovery.shouldCheckSessionOnForeground(1000,false,11000),true)
  assert.equal(recovery.shouldCheckSessionOnForeground(1000,true,1001),true)
  assert.equal(recovery.shouldCheckSessionOnForeground(0,false,1001),true)
  assert.equal(recovery.sessionNextCheckDelay(1000,1000),10000)
  assert.equal(recovery.sessionNextCheckDelay(1000,6000),5000)
  assert.equal(recovery.sessionNextCheckDelay(1000,20000),0)
  assert.deepEqual([1,2,3,4,8,9,20].map(recovery.sessionRetryDelay),[800,1600,3200,6400,102400,120000,120000])
  // Background tabs stop polling without granting a new confirmation.
  const real={setTimeout:global.setTimeout,clearTimeout:global.clearTimeout}
  const tasks=new Map()
  let visible=true, ticks=0, timerId=0
  global.setTimeout=(run)=>{tasks.set(++timerId,run);return timerId}
  global.clearTimeout=id=>tasks.delete(id)
  try {
    const poll=recovery.createVisibleSessionPoll(()=>visible,()=>ticks++)
    poll.schedule(10000);assert.equal(tasks.size,1)
    visible=false;poll.stop();assert.equal(tasks.size,0)
    poll.schedule(10000);assert.equal(tasks.size,0)
    visible=true;poll.schedule(10000)
    const stale=tasks.get(timerId);tasks.delete(timerId)
    visible=false;stale();assert.equal(ticks,0)
    visible=true;poll.schedule(10000)
    const fresh=tasks.get(timerId);tasks.delete(timerId);fresh();assert.equal(ticks,1)
  } finally {Object.assign(global,real)}
  // A transient verifier outage may never authorize an unverified identity.
  let calls=0
  global.fetch=async()=>{calls++;return calls===1?Response.json({}, {status:503}):good()}
  assert.equal((await verifier.verifyStrictPlayerIdentity(token)).uid,'test-user');assert.equal(calls,2)
  calls=0;global.fetch=async()=>{calls++;throw Error('network')}
  await assert.rejects(verifier.verifyStrictPlayerIdentity(token),/AUTH_VERIFICATION_UNAVAILABLE/);assert.equal(calls,2)
  calls=0;global.fetch=async()=>{calls++;return Response.json({}, {status:429})}
  await assert.rejects(verifier.verifyStrictPlayerIdentity(token),/AUTH_VERIFICATION_UNAVAILABLE/);assert.equal(calls,1)
  global.fetch=async()=>bad('INVALID_ID_TOKEN');assert.equal(await verifier.verifyStrictPlayerIdentity(token),null)
  global.fetch=async()=>bad('USER_DISABLED');assert.equal(await verifier.verifyStrictPlayerIdentity(token),null)
  global.fetch=async()=>bad('API key not valid. Please pass a valid API key.')
  await assert.rejects(verifier.verifyStrictPlayerIdentity(token),/AUTH_VERIFICATION_UNAVAILABLE/)
  global.fetch=async()=>Response.json({users:[{localId:'test-user',validSince:String(now+10)}]})
  assert.equal(await verifier.verifyStrictPlayerIdentity(token),null)
  global.fetch=async()=>new Response('not json',{status:200})
  await assert.rejects(verifier.verifyStrictPlayerIdentity(token),/AUTH_VERIFICATION_UNAVAILABLE/)
  assert.equal(await verifier.verifyStrictPlayerIdentity('fake'),null)
  // Client: first login always requires a successful authoritative restore.
  let refreshes=[],requests=[]
  const user={uid:'test-user',isAnonymous:false,getIdToken:async force=>{refreshes.push(force);return 'mock-token'}}
  auth.currentUser=user
  global.fetch=async()=>Response.json({}, {status:503})
  assert.equal(await manager.restoreUserSession(user),'unavailable')
  assert.equal(manager.getSessionConfirmedAt(user.uid),0)
  global.fetch=async()=>Response.json({ok:true,sessionId:'private-lease-public-marker'})
  assert.equal(await manager.restoreUserSession(user),'active')
  const confirmed=manager.getSessionConfirmedAt(user.uid);assert(confirmed>0)
  let duplicateRestoreCalls=0
  global.fetch=async()=>{duplicateRestoreCalls++;return Response.json({}, {status:503})}
  assert.equal(await manager.restoreUserSession(user),'active')
  assert.equal(duplicateRestoreCalls,0,'A recently server-confirmed lease does not need another restore')
  assert.equal(manager.getSessionConfirmedAt(user.uid),confirmed,'A skipped restore may not extend the confirmation')
  global.fetch=async()=>Response.json({ok:false,code:'SESSION_UNAVAILABLE'}, {status:503})
  assert.equal(await manager.checkUserSession(user),'unavailable')
  assert.equal(manager.getSessionConfirmedAt(user.uid),confirmed,'Failed checks may not extend existing confirmation')
  // An expired token is refreshed once; simultaneous callers join one request.
  refreshes=[];requests=[]
  global.fetch=async(_url,options)=>{
    requests.push(JSON.parse(options.body).action)
    return requests.length===1?Response.json({}, {status:401}):Response.json({ok:true,sessionId:'private-lease-public-marker'})
  }
  assert.deepEqual(await Promise.all([manager.checkUserSession(user),manager.checkUserSession(user)]),['active','active'])
  assert.deepEqual(refreshes,[false,true]);assert.deepEqual(requests,['status','status'])
  refreshes=[];requests=[]
  global.fetch=async()=>{requests.push('status');return Response.json({code:'SESSION_REPLACED'}, {status:409})}
  assert.equal(await manager.checkUserSession(user),'conflict');assert.equal(requests.length,1);assert.deepEqual(refreshes,[false])
  // A Firebase token refresh stuck indefinitely is also bounded.
  const realTimeout=global.setTimeout
  global.setTimeout=(fn,ms,...args)=>realTimeout(fn,ms===12000?10:ms,...args)
  user.getIdToken=()=>new Promise(()=>{})
  try{assert.equal(await manager.checkUserSession(user),'unavailable')}finally{global.setTimeout=realTimeout}
  manager.markSessionTerminated()
  assert.equal(manager.getSessionConfirmedAt(user.uid),0);assert.equal(await manager.checkUserSession(user),'conflict')
  // Realistic WebView cold start: sessionStorage is new, persistent storage remains.
  const stored=new Map()
  global.localStorage={getItem:k=>stored.get(k)||null,setItem:(k,v)=>stored.set(k,v),removeItem:k=>stored.delete(k)}
  global.sessionStorage=browserStorage()
  user.getIdToken=async()=> 'mock-token'
  const dependencies={'@/lib/firebase':{auth},'@/lib/session-recovery':recovery,'@/lib/presence-core':{PRESENCE_SESSION_ENDED:'session-ended'}}
  const beforeClose=load('lib/session-manager.ts',dependencies)
  let originalRecovery=''
  global.fetch=async(_url,options)=>{
    const data=JSON.parse(options.body);assert.equal(data.action,'restore')
    originalRecovery=data.recovery;assert.match(originalRecovery,/^[a-f0-9]{64}$/)
    return Response.json({ok:true,sessionId:'same-lease'})
  }
  assert.equal(await beforeClose.restoreUserSession(user),'active')
  const afterClose=load('lib/session-manager.ts',dependencies)
  global.fetch=async(_url,options)=>{
    const data=JSON.parse(options.body);assert.equal(data.action,'restore')
    assert.equal(data.recovery,originalRecovery)
    return Response.json({ok:true,sessionId:'same-lease'})
  }
  assert.equal(await afterClose.restoreUserSession(user),'active')
  assert.equal(afterClose.getVerifiedSessionId(user.uid),'same-lease')
  const resumeActions=[]
  global.fetch=async(_url,options)=>{
    const data=JSON.parse(options.body);resumeActions.push(data.action)
    if(data.action==='status')return Response.json({code:'SESSION_REPLACED'},{status:409})
    assert.equal(data.recovery,originalRecovery)
    return Response.json({ok:true,sessionId:'same-lease'})
  }
  assert.equal(await afterClose.checkUserSession(user),'active')
  assert.deepEqual(resumeActions,['status','restore'])
  global.fetch=async()=>Response.json({ok:true,closed:true})
  assert.equal(await afterClose.releaseUserSession(user),true)
  assert.equal([...stored.keys()].filter(k=>k.startsWith('ap_device_recovery_v1:')).length,0)
  console.log('PASS: bounded confirmation, retry/backoff, upstream outage, token expiry, revoked accounts, no invalid grant, deduplicated checks, immediate handoff and bounded token refresh.')
})().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>{global.fetch=originalFetch})
