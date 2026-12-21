const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
function load(p, deps={}) {
  const x = {}
  new Function('require','exports',ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(n=>n in deps?deps[n]:require(n),x)
  return x
}
const policy=load('lib/username-policy.ts')
const {saveReservedUsername}=load('lib/username-reservation.ts',{
  '@/lib/username-policy':policy,
  '@/lib/economy-helpers':{extractUserCoins:d=>d.acordas,getCanonicalBalancePayload:n=>({acordas:n})},
  'firebase-admin/firestore':{FieldValue:{serverTimestamp:()=>42}},
})
const docs=new Map([['runtimeConfig/usernames',{enforce:true,ready:false}]])
for(const uid of ['a','b'])docs.set('users/'+uid,{acordas:2000,displayName:uid,usernamePending:true})
let sequence=0, queue=Promise.resolve()
const ref=path=>({path,collection:n=>({doc:id=>ref(path+'/'+n+'/'+(id??++sequence))})})
const read=r=>({exists:docs.has(r.path),get:k=>docs.get(r.path)?.[k],data:()=>docs.get(r.path)})
const merge=(r,v)=>docs.set(r.path,{...docs.get(r.path),...v})
const db={doc:ref,collection:path=>({doc:id=>ref(path+'/'+id)}),runTransaction(fn){
  const next=queue.then(async()=>{const ops=[];const tx={
    getAll:async(...refs)=>refs.map(read),get:async r=>read(r),set:(r,v)=>ops.push(()=>merge(r,v)),
    update:(r,v)=>ops.push(()=>merge(r,v)),create:(r,v)=>ops.push(()=>{assert.ok(!docs.has(r.path));merge(r,v)}),
    delete:r=>ops.push(()=>docs.delete(r.path))
  };const out=await fn(tx);ops.forEach(f=>f());return out})
  queue=next.catch(()=>{});return next
}}
async function main(){
 await assert.rejects(saveReservedUsername(db,'a',{proposed:'Luz'}),/ainda não está disponível/)
 await queue
 docs.get('runtimeConfig/usernames').ready=true
 const claims=await Promise.allSettled([saveReservedUsername(db,'a',{proposed:'Lúz'}),saveReservedUsername(db,'b',{proposed:'LUZ'})])
 if (claims[0].status!=="fulfilled") throw claims[0].reason
 assert.equal(claims[0].value.charge,0);assert.equal(claims[1].reason.reason,'taken')
 assert.equal(docs.get('users/b').acordas,2000)
 const legacyId='users/legacy'
 docs.set(legacyId,{acordas:999,name:'Viriato',displayName:'Viriato',usernameChosen:true})
 await assert.rejects(saveReservedUsername(db,'legacy',{proposed:'Atlântico',expectedCurrentName:'Viriato',confirmCost:1000}),e=>e.reason==='balance')
 await assert.rejects(saveReservedUsername(db,'legacy',{proposed:'Atlântico',initial:true}),e=>e.reason==='confirm')
 docs.set('deleted_accounts/b',{})
 await assert.rejects(saveReservedUsername(db,'b',{proposed:'Minho'}),e=>e.reason==='profile')
 docs.delete('deleted_accounts/b')
 assert.equal(docs.get(legacyId).acordas,999)
 const change={proposed:'Douro',expectedCurrentName:'Lúz',confirmCost:1000}
 const [{charge},retry]=await Promise.all([saveReservedUsername(db,'a',change),saveReservedUsername(db,'a',change)])
 assert.equal(charge,1000);assert.equal(retry.unchanged,true);assert.equal(docs.get('users/a').acordas,1000)
 assert.equal([...docs.keys()].filter(k=>k.startsWith('users/a/usernameChanges/')).length,1)
 const same=await saveReservedUsername(db,'a',{proposed:'DÓURO'})
 assert.equal(same.charge,0);assert.equal(same.name,'Douro')
 await assert.rejects(saveReservedUsername(db,'b',{proposed:'Douro'}),e=>e.reason==='taken')
 assert.equal(docs.get('users/b').acordas,2000)
 console.log('Passou: bloqueio antes da migração, concorrência, débito único e conflito sem cobrança.')
}
main().catch(e=>{console.error(e);process.exitCode=1})
