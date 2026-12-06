// Isolated regression tests: canonical Firestore transactions, no production writes.
const assert=require('node:assert/strict')
const Module=require('node:module'), fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const root=path.resolve(__dirname,'..'),load=Module._load
let admin, fakeAuth
const question={id:'q1',options:['Lisboa','Porto','Coimbra','Faro'],correctAnswer:0,category:'geografia',question:'Capital?'}
Module._load=function(name,parent,main){
  if(name==='@/lib/firebase-admin') return admin
  if(name==='@/lib/exclusive-session')return {verifyPlayerSession:async (req, token) => admin.getAdminAuth().verifyIdToken(token || req.headers.get('authorization')?.replace(/^Bearer /i,''))}
  if(name==='@/lib/question-system/registry')return {QuestionRegistry:{getInstance:()=>({getQuestionById:id=>id==='q1'?question:undefined})}}
  if(name==='@/lib/firebase')return {auth:fakeAuth}
  if(name.startsWith('@/'))name=path.join(root,name.slice(2))
  return load.call(this,name,parent,main)
}
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f)
const {xpProgress,isVerifiedAnswer}=require('../lib/xp-integrity.ts')
assert.equal(xpProgress({xp:'1500',stats:{totalXp:100}},60).xp,1560)
assert.equal(xpProgress({stats:{totalXp:950}},60).xp,1010)
assert.equal(xpProgress({xp:Infinity,stats:{totalXp:950}},60).xp,1010)
assert.equal(isVerifiedAnswer(question,{selectedOption:'D',selectedAnswerText:'Lisboa'}),true)
assert.equal(isVerifiedAnswer(question,{selectedOption:'A',selectedAnswerText:'Porto'}),false)
assert.equal(isVerifiedAnswer(question,{selectedOption:'',selectedAnswerText:'Lisboa'}),false)
const data=new Map([
  ['users/alice',{xp:1000,coins:50,displayName:'Alice'}],
  ['publicProfiles/alice',{xp:10,level:1}],
  ['users/bob',{stats:{totalXp:900},coins:50,displayName:'Bob'}],
  ['users/charlie',{xp:200,coins:50,displayName:'Charlie',dailyReward:{lastClaimedDate:require('../lib/daily-reward-core').getYesterdayDateString(),currentDay:1}}],
])
let ids=0, queue=Promise.resolve()
const snap=p=>({exists:data.has(p),data:()=>data.get(p),get:k=>data.get(p)?.[k]})
const doc=p=>({path:p,id:p.split('/').at(-1),collection:n=>collection(p+'/'+n),get:async()=>snap(p)})
const collection=p=>({doc:(id='auto'+(++ids))=>doc(p+'/'+id)})
function apply(p,values,merge){
  const next=merge?{...data.get(p)}:{}
  for(const [k,v] of Object.entries(values)){
    const parts=k.split('.');let cur=next
    for(const part of parts.slice(0,-1)){cur[part]={...cur[part]};cur=cur[part]}
    const key=parts.at(-1)
    if(v?.constructor?.name==='NumericIncrementTransform')cur[key]=(Number(cur[key])||0)+v.operand
    else if(v?.constructor?.name==='ArrayUnionTransform')cur[key]=[...new Set([...(cur[key]||[]),...v.elements])]
    else cur[key]=v
  }
  data.set(p,next)
}
const db={collection,runTransaction(fn){
  const p=queue.then(async()=>{const writes=[];const tx={get:async ref=>snap(ref.path),set:(ref,v,opt)=>writes.push(()=>apply(ref.path,v,opt?.merge)),update:(ref,v)=>writes.push(()=>apply(ref.path,v,true))};const out=await fn(tx);writes.forEach(w=>w());return out})
  queue=p.catch(()=>{});return p
}}
admin={getAdminAuth:()=>({verifyIdToken:async token=>['alice','bob','charlie'].includes(token)?{uid:token}:null}),getAdminFirestore:()=>db}
const {POST:complete}=require('../app/api/quiz/complete/route.ts')
const {POST:sync}=require('../app/api/progression/sync/route.ts')
const {POST:daily}=require('../app/api/daily-reward/route.ts')
const req=(token,body={})=>new Request('http://localhost/api',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
const body=id=>({gameId:id,answers:[{questionId:'q1',selectedOption:'D',selectedAnswerText:'Lisboa',isCorrect:false},{questionId:'q1',selectedOption:'D',selectedAnswerText:'Lisboa'}],correctCount:999999,score:999999,difficultyMultiplier:100000})
const json=async r=>({status:r.status,...await r.json()})
;(async()=>{
  assert.equal((await complete(req('invalid',body('a')))).status,401)
  const first=await Promise.all([complete(req('alice',body('a'))),complete(req('alice',body('a')))]).then(rs=>Promise.all(rs.map(json)))
  assert.equal(first.filter(r=>r.data?.alreadyProcessed).length,1)
  assert.equal(data.get('users/alice').xp,1060)
  assert.equal(data.get('users/alice').stats.totalXp,1060)
  assert.equal(data.get('publicProfiles/alice').xp,1060)
  await Promise.all([complete(req('alice',body('b'))),complete(req('alice',body('c')))])
  assert.equal(data.get('users/alice').xp,1180)
  assert.equal(data.get('publicProfiles/alice').xp,1180)
  const replay=await json(await complete(req('alice',body('a'))))
  assert.equal(replay.data.newTotalXp,1180)
  assert.equal(replay.data.newLevel,xpProgress({xp:1180}).level)
  assert.equal((await complete(req('bob',body('a')))).status,500)
  assert.equal((await complete(req('bob',{gameId:'fake',answers:[{questionId:'fake',isCorrect:true}]}))).status,422)
  const legacy=await json(await complete(req('bob',body('legacy'))))
  assert.equal(legacy.data.newTotalXp,960)
  assert.equal(data.get('users/bob').xp,960)
  assert.equal(data.get('publicProfiles/bob').xp,960)
  data.set('publicProfiles/alice',{xp:1,level:1})
  await sync(req('alice'))
  assert.equal(data.get('publicProfiles/alice').xp,1180)
  const claims=await Promise.all([daily(req('charlie')),daily(req('charlie'))]).then(rs=>Promise.all(rs.map(json)))
  assert.equal(claims.filter(r=>r.success).length,1)
  assert.equal(data.get('users/charlie').xp,350)
  assert.equal(data.get('publicProfiles/charlie').xp,350)
  // Simulate network loss followed by retry under the same authenticated account.
  const cache=new Map()
  global.localStorage=new Proxy({setItem:(k,v)=>cache.set(k,v),getItem:k=>cache.get(k),removeItem:k=>cache.delete(k)},{
    ownKeys:()=>[...cache.keys()],getOwnPropertyDescriptor:()=>({configurable:true,enumerable:true})})
  fakeAuth={currentUser:{uid:'alice',getIdToken:async()=> 'alice'}}
  const pending=require('../lib/pending-xp')
  global.fetch=async()=>{throw new Error('offline')}
  await assert.rejects(pending.submitXpReward('alice','/api/quiz/complete','pending',body('pending')))
  assert.equal(cache.size,1)
  fakeAuth.currentUser={uid:'bob',getIdToken:async()=> 'bob'}
  await pending.retryPendingXp('bob');assert.equal(cache.size,1)
  fakeAuth.currentUser={uid:'alice',getIdToken:async()=> 'alice'}
  global.fetch=async(url,opt)=>complete(req('alice',JSON.parse(opt.body)))
  await pending.retryPendingXp('alice')
  assert.equal(cache.size,0)
  assert.equal(data.get('users/alice').xp,1240)
  assert.equal(data.get('publicProfiles/alice').xp,1240)
  console.log('PASS: verified shuffled answers, duplicate requests, parallel matches, stale receipts, legacy XP, ranking repair, daily rewards, offline replay, account isolation.')
})().catch(err=>{console.error(err);process.exitCode=1})
