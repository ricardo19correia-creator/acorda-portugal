import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import vm from 'node:vm'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const hash = (s) => createHash('sha256').update(s).digest('hex')
const docs = new Map()
const receipts = new Map()
let consumeFailures = 0, consumed = 0, ackFailures = 0, acknowledged = 0
function merge(old, val) { const result={...old}; for(const [k,v] of Object.entries(val)) { if(v && typeof v === 'object' && '__union' in v) result[k]=[...new Set([...(old?.[k]||[]), ...v.__union])]; else if(v && typeof v === 'object' && !Array.isArray(v)) result[k]=merge(old?.[k],v); else result[k]=v } return result }
const snap = (key) => ({ exists: docs.has(key), data: () => docs.get(key) })
function ref(key) { return { key, collection: (name) => ({ doc: (id) => ref(key+'/'+name+'/'+id) }), get: async () => snap(key), set: async (value, opts) => { docs.set(key, opts?.merge ? merge(docs.get(key),value) : value) } } }
let transactionQueue = Promise.resolve()
const db = {
  collection: (name) => ({ doc: (id) => ref(name+'/'+id) }),
  runTransaction(fn) {
    const run = transactionQueue.then(async () => {
      const writes = []
      const result = await fn({get:async(r)=>snap(r.key),set:(r,value,opts)=>writes.push([r,value,opts])})
      for (const [r,v,o] of writes) await r.set(v,o)
      return result
    })
    transactionQueue = run.catch(()=>{})
    return run
  }
}
const context = vm.createContext({console:{log(){},warn(){},error(){}}, process:{env:{NODE_ENV:'production'}},Date})
const stub = (exports) => new vm.SyntheticModule(Object.keys(exports),function(){ for(const [key,value] of Object.entries(exports)) this.setExport(key,value) },{context})
const source = (path)=>new vm.SourceTextModule(stripTypeScriptTypes(readFileSync(new URL(path,root),'utf8'),{mode:'transform'}),{context,identifier:path})
const config = source('config/google-play-products.ts')
const route = source('app/api/billing/google-play/verify/route.ts')
const modules = {
  '@/lib/exclusive-session':stub({verifyPlayerSession:async(req)=>req.uid?{uid:req.uid}:null}),
  'next/server':stub({NextRequest:class{},NextResponse:{json:(body,options)=>({status:options?.status??200,body})}}),
  '@/lib/firebase-admin':stub({getAdminFirestore:()=>db}),
  'firebase-admin/firestore':stub({FieldValue:{serverTimestamp:()=>0,arrayUnion:(...values)=>({__union:values})}}),
  'crypto':stub({createHash}),
  '@/config/google-play-products':config,
  '@/lib/google-play-server':stub({
    verifyGooglePlayPurchaseToken:async({purchaseToken})=>receipts.get(purchaseToken)||{valid:false},
    consumeGooglePlayPurchase:async({purchaseToken})=>{
      if(consumeFailures>0){consumeFailures--;return {success:false}}
      const receipt=receipts.get(purchaseToken)
      if(!receipt?.valid) return {success:false}
      if(receipt.consumptionState===1) return {success:false}
      receipt.consumptionState=1; consumed++; return {success:true}
    },
    acknowledgeGooglePlayPurchase:async({purchaseToken})=>{
      if(ackFailures>0){ackFailures--;return {success:false}}
      const receipt=receipts.get(purchaseToken);if(!receipt?.valid) return {success:false}
      if(receipt.acknowledgementState===1) return {success:false}
      receipt.acknowledgementState=1;acknowledged++;return {success:true}
    },
    logGooglePlayEvent(){},maskToken:()=>'*'
  }),
  '@/lib/economy-helpers':stub({extractUserCoins:(d)=>d?.coins??0,getCanonicalBalancePayload:(coins)=>({coins})})
}
await route.link((specifier)=>{assert.ok(modules[specifier],specifier);return modules[specifier]})
await route.evaluate()
const post = route.namespace.POST
const token = (id,uid='playerA',fields={})=>{receipts.set(id,{valid:true,purchaseState:'PURCHASED',orderId:'ORDER-'+id,quantity:1,consumptionState:0,obfuscatedExternalAccountId:hash(uid),...fields});return id}
const call = (id,uid='playerA',extra={})=>post({uid,json:async()=>({productId:'acordas_500',purchaseToken:id,packageName:'pt.acordaportugal.app',userId:uid,...extra})})
const balance=(uid='playerA')=>docs.get('users/'+uid)?.coins??0
let cases=0
async function check(name,fn){await fn();cases++;console.log('PASS',name)}
await check('paid receipt credits 500 once and confirms consumption',async()=>{const r=await call(token('paid'));assert.equal(r.status,200);assert.equal(r.body.acordasGranted,500);assert.equal(balance(),500);assert.equal(consumed,1)})
await check('same receipt cannot duplicate',async()=>{const r=await call('paid');assert.equal(r.status,200);assert.equal(r.body.alreadyProcessed,true);assert.equal(r.body.acordasGranted,0);assert.equal(balance(),500)})
await check('processed receipt cannot be claimed by another player',async()=>{assert.equal((await call('paid','playerB')).status,403);assert.equal(balance('playerB'),0)})
await check('new receipt belongs to different player',async()=>{assert.equal((await call(token('other','playerB'))).status,403);assert.equal(balance(),500)})
await check('missing account binding',async()=>{assert.equal((await call(token('missing','playerA',{obfuscatedExternalAccountId:undefined}))).status,403);assert.equal(balance(),500)})
await check('wrong package, supplied account, unsupported product',async()=>{assert.equal((await call('paid','playerA',{packageName:'other.app'})).status,400);assert.equal((await call('paid','playerA',{userId:'playerB'})).status,403);assert.equal((await call('paid','playerA',{productId:'remove_ads'})).status,400)})
await check('unconfirmed and cancelled payment deliver nothing',async()=>{assert.equal((await call(token('pending','playerA',{valid:false,purchaseState:'PENDING'}))).status,202);assert.equal((await call(token('cancelled','playerA',{valid:false,purchaseState:'CANCELED'}))).status,400);assert.equal(balance(),500)})
await check('unrecorded consumed receipt rejected',async()=>{assert.equal((await call(token('consumed','playerA',{consumptionState:1}))).status,409);assert.equal(balance(),500)})
await check('quantity not matching single item triggers review',async()=>{assert.equal((await call(token('multi','playerA',{quantity:2}))).status,409);assert.equal(balance(),500)})
await check('server confirmation failure, retry delivers exactly once',async()=>{consumeFailures=1;assert.equal((await call(token('retry'))).status,503);assert.equal(balance(),1000);assert.equal((await call('retry')).status,200);assert.equal(balance(),1000);assert.equal((await call('retry')).body.acordasGranted,0)})
await check('parallel validation credits only once',async()=>{const id=token('parallel');const rs=await Promise.all([call(id),call(id)]);assert.ok(rs.every(r=>r.status===200));assert.equal(balance(),1500);assert.equal(rs.reduce((a,r)=>a+r.body.acordasGranted,0),500)})
await check('legacy exact opaque UID receipt',async()=>{assert.equal((await call(token('legacy','playerA',{obfuscatedExternalAccountId:'playerA'}))).status,200);assert.equal(balance(),2000)})
await check('unauthenticated payment rejected',async()=>{assert.equal((await call('paid',null)).status,401)})
console.log(cases+' simulated cases passed; no Google or Firebase calls.')
await check('all five coin packs credit their canonical amount',async()=>{
  for (const [sku,amount] of [['acordas_500',500],['acordas_1200',1200],['acordas_3000',3000],['acordas_7000',7000],['acordas_15000',15000]]) {
    const uid='pack-'+sku
    const id=token('test-'+sku,uid)
    const result=await call(id,uid,{productId:sku})
    assert.equal(result.status,200)
    assert.equal(balance(uid),amount)
    assert.equal(result.body.acordasGranted,amount)
  }
})
console.log(cases+' simulated scenario groups passed.')

await check('a paid Technician goes to inventory and preserves previous assets and balance',async()=>{
  docs.set('users/tech',{coins:150,inventory:{avatars:['avatar_01'],frames:['frame_1']},unlockedAvatars:['avatar_01']})
  const id=token('tech-purchase','tech')
  const result=await call(id,'tech',{productId:'avatar_15'})
  assert.equal(result.status,200);assert.equal(result.body.avatarGranted,'avatar_15');assert.equal(balance('tech'),150)
  assert.deepEqual([...docs.get('users/tech').inventory.avatars],['avatar_01','avatar_15'])
  assert.deepEqual(docs.get('users/tech').inventory.frames,['frame_1']);assert.equal(acknowledged,1)
  assert.equal((await call(id,'tech',{productId:'avatar_15'})).status,200)
  assert.equal(acknowledged,1);assert.equal((await call(id,'playerB',{productId:'avatar_15'})).status,403)
})
await check('direct paid item acknowledgement retry keeps original entitlement',async()=>{
  docs.set('users/tech2',{coins:250,inventory:{avatars:[]}})
  ackFailures=1
  const id=token('tech-retry','tech2')
  const r=await call(id,'tech2',{productId:'avatar_15'})
  assert.equal(r.status,503)
  assert.deepEqual([...docs.get('users/tech2').inventory.avatars],['avatar_15'])
  assert.equal((await call(id,'tech2',{productId:'avatar_15'})).status,200)
  assert.deepEqual([...docs.get('users/tech2').inventory.avatars],['avatar_15'])
  assert.equal((await call(token('tech-duplicate','tech2'),'tech2',{productId:'avatar_15'})).status,409)
})
console.log(cases+' simulated scenario groups passed.')
