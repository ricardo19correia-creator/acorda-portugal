const assert = require('node:assert/strict')
const Module = require('node:module'), fs = require('node:fs'), path = require('node:path')
const ts=require('typescript')
const root=path.resolve(__dirname,'..'), now=Date.parse('2026-12-29T12:00:00Z')
let data, reads=0
const old=Module._load
Module._load=function(name,...args){
  if(name==='@/lib/firebase-admin')return {getAdminFirestore:()=>({ collection:()=>({doc:()=>({get:async()=>{reads++;return {data:()=>data}}})})})}
  if(name.startsWith('@/'))name=path.join(root,name.slice(2))
  return old.call(this,name,...args)
}
require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,p)
const {FUTURE_TOPICS,lisbonDate,publicForecast}=require(root+'/lib/future-daily-edition.ts')
const {getOpenFutureCount}=require(root+'/lib/future-catalog-count.ts')
const day=lisbonDate(now)
;(async()=>{
 delete process.env.FUTURE_DAILY_ENABLED
 assert.equal(await getOpenFutureCount(now),0)
 assert.equal(reads,0)
 process.env.FUTURE_DAILY_ENABLED='1'
 data={id:day,editorialStatus:'approved',status:'open',opensAt:now-600,questions:FUTURE_TOPICS.flatMap(([category],c)=>Array.from({length:10},(_,i)=>({
 id:'q-'+c+'-'+i,title:'Fixture '+c+' '+i,category,options:['Sim','Não'],criterion:'Critério verificável de teste',source:'https://example.test/criterion',closesAt:now+60_000,resolveBy:now+600_000,
 aiBaseline:{choice:1,rationale:'segredo do teste'}, ...(category==='desafio-visual'?{visual:{kind:'image',url:'https://example.test/artwork',source:'https://example.test/author',rights:'synthetic only',accessibleClue:'Descrição equivalente'}}:{})
 })))}
 data.questions[0].outcome={type:'cancelled',reason:'teste cancelado'}
 assert.equal(await getOpenFutureCount(now),139)
 assert.equal(await getOpenFutureCount(now+60_000),0)
 assert.equal(publicForecast(data.questions[0],now).status,'cancelled')
 assert.equal(reads,1)
 console.log('PASS: no Firestore reads while closed; correct playable count before and after the deadline.')
})().catch(err=>{console.error(err);process.exitCode=1})
