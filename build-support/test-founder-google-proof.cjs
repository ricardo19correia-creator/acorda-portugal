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
