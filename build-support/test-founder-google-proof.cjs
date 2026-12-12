const assert=require('node:assert/strict')
const fs=require('node:fs'),ts=require('typescript')
const {outputText}=ts.transpileModule(fs.readFileSync('lib/founder-google-proof.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
const m={exports:{}};new Function('require','exports','module',outputText)(require,m.exports,m)
const {ownerProofClaims,FOUNDER_EMAIL}=m.exports
const now=1700000000, aud=['test-project.apps.googleusercontent.com']
const good={iss:'https://accounts.google.com',aud:aud[0],exp:now+60,iat:now-5,email:FOUNDER_EMAIL,email_verified:true,sub:'123456789'}
assert.equal(ownerProofClaims(good,now,aud),good.sub)
for(const patch of [{iss:'https://other.invalid'},{aud:'other.apps.googleusercontent.com'},{azp:'other.apps.googleusercontent.com'},{exp:now},{iat:now-601},{iat:now+100},{email:'someone@example.com'},{email_verified:false},{sub:''},{sub:'wrong/uid'}])assert.equal(ownerProofClaims({...good,...patch},now,aud),null)
console.log('PASS: founder Google proof claims, expected audience, issuer, freshness, email and subject; no live identity or signing keys used')

const {verifiedGoogleOwnerSubject,trustedGoogleAccessMetadata,verifyGoogleOwnerAccess}=m.exports
assert.equal(verifiedGoogleOwnerSubject({email:FOUNDER_EMAIL,email_verified:'true',sub:good.sub}),good.sub)
assert.equal(verifiedGoogleOwnerSubject({email:FOUNDER_EMAIL,verified_email:true,id:good.sub}),good.sub)
for(const v of [{email:FOUNDER_EMAIL,email_verified:'false',sub:good.sub},{email:'someone@example.com',verified_email:true,id:good.sub},{email:FOUNDER_EMAIL,verified_email:true,id:'not-a-subject'}])assert.equal(verifiedGoogleOwnerSubject(v),null)
assert.equal(trustedGoogleAccessMetadata({aud:aud[0],expires_in:'60'},aud),true)
assert.equal(trustedGoogleAccessMetadata({issued_to:aud[0],expires_in:60},aud),true)
for(const v of [{aud:'other',expires_in:60},{aud:aud[0],azp:'other',expires_in:60},{aud:aud[0],issued_to:'other',expires_in:60},{aud:aud[0],expires_in:0},{aud:aud[0]}])assert.equal(trustedGoogleAccessMetadata(v,aud),false)
async function testAccess(){
 const original=global.fetch
 try{
  const meta={aud:aud[0],expires_in:60,sub:good.sub}
  const run=async responses=>{
   let n=0
   global.fetch=async()=>{const v=responses[n++];if(!v)throw Error('unexpected network request');return {ok:v.ok!==false,status:v.status||200,json:async()=>v}}
   return verifyGoogleOwnerAccess('test-token',aud)
  }
  assert.equal(await run([{...meta,email:FOUNDER_EMAIL,email_verified:'true'}]),good.sub)
  assert.equal(await run([meta,{ok:false,status:403},{id:good.sub,email:FOUNDER_EMAIL,verified_email:true}]),good.sub)
  assert.equal(await run([meta,{sub:'9999',email:FOUNDER_EMAIL,email_verified:true},{id:'9999',email:FOUNDER_EMAIL,verified_email:true}]),null)
  assert.equal(await run([{...meta,aud:'wrong'}]),null)
  assert.equal(await run([meta,{sub:good.sub,email:'wrong@example.com',email_verified:true},{id:good.sub,email:FOUNDER_EMAIL,verified_email:false}]),null)
  console.log('PASS: Google access proof response formats, audience, expiry, email and subject mismatch; mocked network only')
 }finally{global.fetch=original}
}
testAccess().catch(e=>{console.error(e);process.exitCode=1})

const {verifiedFirebaseGoogleOwnerSubject}=m.exports
const firebaseIdentity={uid:'archived-source',anonymous:false,authTime:now-5,email:FOUNDER_EMAIL,emailVerified:true,firebase:{sign_in_provider:'google.com'}}
const signedFirebase={sub:firebaseIdentity.uid,auth_time:firebaseIdentity.authTime,email:FOUNDER_EMAIL,email_verified:true,firebase:{sign_in_provider:'google.com',identities:{'google.com':[good.sub]}}}
const authRecord={localId:firebaseIdentity.uid,email:FOUNDER_EMAIL,emailVerified:true,providerUserInfo:[{providerId:'google.com',rawId:good.sub,email:FOUNDER_EMAIL}]}
assert.equal(verifiedFirebaseGoogleOwnerSubject(firebaseIdentity,signedFirebase,authRecord,now),good.sub)
for(const [i,c,s,t] of [
 [{...firebaseIdentity,emailVerified:false},signedFirebase,authRecord,now],
 [firebaseIdentity,{...signedFirebase,email_verified:false},authRecord,now],
 [firebaseIdentity,{...signedFirebase,sub:'other'},authRecord,now],
 [firebaseIdentity,{...signedFirebase,firebase:{...signedFirebase.firebase,identities:{'google.com':['999']}}},authRecord,now],
 [firebaseIdentity,signedFirebase,{...authRecord,disabled:true},now],
 [firebaseIdentity,signedFirebase,{...authRecord,providerUserInfo:[{providerId:'google.com',rawId:good.sub,email:'other@example.com'}]},now],
 [firebaseIdentity,signedFirebase,authRecord,now+301],
])assert.equal(verifiedFirebaseGoogleOwnerSubject(i,c,s,t),null)
console.log('PASS: fresh verified Firebase Google identity, exact owner email and provider subject; rejects mismatches and stale login')
