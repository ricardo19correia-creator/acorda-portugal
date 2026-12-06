/** Isolated identity and authorization regressions. Real crypto for the native handoff,
 * simulated Google responses and Firestore. No external calls or users. */
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const root=path.resolve(__dirname,'..')
function load(file, mocks={}) {
  const code=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const mod={exports:{}}
  new Function('require','exports','module',code)(id=>Object.hasOwn(mocks,id)?mocks[id]:require(id),mod.exports,mod)
  return mod.exports
}
const { resolveAccountIdentity }=load('lib/account-identity.ts')
const auth=load('lib/personal-avatar-auth.ts',{'@/lib/firebase-admin':{getAdminCredentials:()=>({projectId:'test-project'})}})
const now=Math.floor(Date.now()/1000), enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url')
const jwt=(claims={})=>enc({alg:'RS256',kid:'test'})+'.'+enc({aud:'test-project',iss:'https://securetoken.google.com/test-project',sub:'test-user',exp:now+3600,iat:now,auth_time:now-10,firebase:{sign_in_provider:'google.com'},...claims})+'.signature'
const verified={localId:'test-user',email:'player@example.test',emailVerified:true,providerUserInfo:[{providerId:'google.com',email:'player@example.test'}],validSince:String(now-20)}
const oldFetch=global.fetch
const storage=new Map()
const browserStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
;(async()=>{
  assert.deepEqual(resolveAccountIdentity('u','a@example.test',true,[{providerId:'google.com',email:'a@example.test'}]),{uid:'u',email:'a@example.test',emailVerified:true,providerIds:['google.com']})
  assert.equal(resolveAccountIdentity('u',null,false,[{providerId:'google.com',email:'a@example.test'}]).email,'a@example.test')
  assert.equal(resolveAccountIdentity('u',null,false,[{providerId:'google.com',email:'a@example.test'}]).emailVerified,null)
  assert.equal(resolveAccountIdentity('u',null,false,[]).emailVerified,null)
  assert.equal(resolveAccountIdentity('u',null,undefined,[{providerId:'google.com',email:'a@example.test'},{providerId:'password',email:'b@example.test'}]).email,null)
  assert.equal(resolveAccountIdentity('u','a@example.test',false,[{providerId:'password'}]).emailVerified,false)
  global.fetch=async()=>Response.json({users:[verified]})
  let id=await auth.verifyStrictPlayerIdentity(jwt({admin:true}))
  assert.equal(id.emailVerified,true)
  assert.deepEqual(id.providers,[{providerId:'google.com',email:'player@example.test'}])
  assert.deepEqual(id.customClaims,{},'JWT payload alone must not grant admin')
  assert.equal(await auth.verifyStrictPlayerIdentity(jwt({aud:'other'})),null)
  assert.equal(await auth.verifyStrictPlayerIdentity(jwt({exp:now-1})),null)
  assert.equal(await auth.verifyStrictPlayerIdentity('test-token-test-user'),null)
  global.fetch=async()=>Response.json({error:{message:'INVALID_ID_TOKEN'}},{status:400})
  assert.equal(await auth.verifyStrictPlayerIdentity(jwt({admin:true})),null)
  global.fetch=async()=>Response.json({users:[{...verified,localId:'other-user'}]})
  assert.equal(await auth.verifyStrictPlayerIdentity(jwt()),null)
  global.fetch=async()=>Response.json({users:[{...verified,validSince:now}]})
  assert.equal(await auth.verifyStrictPlayerIdentity(jwt()),null)
  global.fetch=async()=>Response.json({users:[{...verified,disabled:true}]})
  assert.equal(await auth.verifyStrictPlayerIdentity(jwt()),null)
  let record=null
  const db={collection:()=>({doc:()=>({get:async()=>({exists:!!record,data:()=>record}),set:async()=>{}})})}
  const admin=load('lib/admin-auth.ts',{'@/lib/personal-avatar-auth':auth,'@/lib/firebase-admin':{getAdminFirestore:()=>db}})
  const request=(token)=>new Request('https://localhost/admin',{headers:{authorization:'Bearer '+token}})
  global.fetch=async()=>Response.json({error:{message:'INVALID_ID_TOKEN'}},{status:400})
  assert.equal((await admin.verifyAdminRequest(request(jwt({admin:true,email:'ricardo19correia@gmail.com'})))).status,401)
  const account=(fields)=>{global.fetch=async()=>Response.json({users:[{...verified,...fields}]})}
  account({email:'ricardo19correia-unrelated@example.test',emailVerified:true})
  assert.equal((await admin.verifyAdminRequest(request(jwt()))).status,403)
  account({email:'ricardo19correia@gmail.com',emailVerified:false})
  assert.equal((await admin.verifyAdminRequest(request(jwt()))).status,403)
  account({email:'ricardo19correia@gmail.com',emailVerified:true})
  assert.equal((await admin.verifyAdminRequest(request(jwt()))).status,200)
  record={active:false,role:'admin',uid:'test-user'}
  assert.equal((await admin.verifyAdminRequest(request(jwt()))).status,403)
  record=null
  account({customAttributes:JSON.stringify({admin:true})})
  assert.equal((await admin.verifyAdminRequest(request(jwt()))).status,200)
  const adminVerifier=load('lib/firebase-admin.ts',{'./personal-avatar-auth':auth})
  global.fetch=async()=>Response.json({error:{message:'INVALID_ID_TOKEN'}},{status:400})
  assert.equal(await adminVerifier.verifyFirebaseIdToken('test-token-test-user'),null)
  assert.equal(await adminVerifier.verifyFirebaseIdToken(jwt({admin:true})),null)
  console.log('PASS: canonical identity, provider-only address, unknown verification, wrong UID, expired/revoked/disabled credentials, fake QA tokens, admin impersonation and inactive admin denial.')
  const route=load('app/api/account/identity/route.ts',{'next/server':{NextResponse:{json:(body,init)=>Response.json(body,init)}},'@/lib/exclusive-session':{verifyPlayerSession:async r=>r.headers.get('authorization')==='Bearer genuine'?id:null},'@/lib/account-identity':{resolveAccountIdentity}})
  const denied=await route.GET(new Request('https://localhost/api/account/identity?uid=other'))
  assert.equal(denied.status,401)
  const ok=await route.GET(new Request('https://localhost/api/account/identity?uid=other',{headers:{authorization:'Bearer genuine'}}))
  assert.equal(ok.status,200);assert.equal((await ok.json()).uid,'test-user');assert.match(ok.headers.get('cache-control'),/no-store/)
  const native=load('lib/native-auth-handoff.ts')
  const attempt=await native.beginNativeAuth('/perfil',browserStorage)
  const credential={idToken:'test-only-google-credential',accessToken:null}
  const payload=await native.encryptNativeCredential(attempt.state,attempt.publicKey,credential)
  assert.ok(!payload.includes(credential.idToken))
  assert.deepEqual(await native.openNativeCredential(attempt.state,payload,browserStorage),{credential,target:'/perfil'})
  await assert.rejects(native.openNativeCredential('A'.repeat(43),payload,browserStorage))
  const damaged=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'))
  damaged.ciphertext=damaged.ciphertext.slice(0,-5)+'ABCDE'
  await assert.rejects(native.openNativeCredential(attempt.state,Buffer.from(JSON.stringify(damaged)).toString('base64url'),browserStorage))
  native.finishNativeAuth(attempt.state,browserStorage)
  await assert.rejects(native.openNativeCredential(attempt.state,payload,browserStorage))
  const next=await native.beginNativeAuth('/jogar',browserStorage)
  const expired=JSON.parse([...storage.values()][0]);expired.createdAt=Date.now()-6*60*1000
  storage.set([...storage.keys()][0],JSON.stringify(expired))
  await assert.rejects(native.openNativeCredential(next.state,payload,browserStorage),/expirou/)
  console.log('PASS: authenticated private identity API; real RSA/AES-GCM roundtrip, wrong state, tamper, replay and expiration denied.')
})().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>{global.fetch=oldFetch})
