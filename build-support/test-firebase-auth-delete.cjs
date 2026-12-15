// Mocked REST regression: no production account or network is touched.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const code=ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'../lib/firebase-auth-delete.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
const mod={exports:{}}
new Function('require','exports','module',code)(id=>{assert.equal(id,'@/lib/firebase-admin');return {getAdminApp:()=>({options:{credential:{getAccessToken:async()=>({access_token:'mock'})}}}),getAdminCredentials:()=>({projectId:'test-project'})}},mod.exports,mod)
const {deleteFirebaseAuthAccount}=mod.exports
;(async()=>{
 let requests=0
 global.fetch=async(url,options)=>{requests++;assert.equal(url,'https://identitytoolkit.googleapis.com/v1/accounts:delete');assert.deepEqual(JSON.parse(options.body),{localId:'test-user',targetProjectId:'test-project'});assert.equal(options.headers.Authorization,'Bearer mock');return Response.json({})}
 await deleteFirebaseAuthAccount('test-user')
 await assert.rejects(()=>deleteFirebaseAuthAccount('other/path'))
 assert.equal(requests,1)
 global.fetch=async()=>Response.json({error:{message:'USER_NOT_FOUND'}},{status:400})
 await deleteFirebaseAuthAccount('test-user')
 global.fetch=async()=>Response.json({error:{message:'PERMISSION_DENIED'}},{status:403})
 await assert.rejects(()=>deleteFirebaseAuthAccount('test-user'))
 console.log('PASS: Firebase REST account deletion, exact UID/project, missing account retry and permission failure')
})().catch(e=>{console.error(e);process.exit(1)})
