const assert = require('node:assert/strict')
const fs = require('node:fs');const path=require('node:path')
const ts=require('typescript');const root=path.resolve(__dirname,'..')
const loaded=new Map(), injected={}
function load(file) {
  file=path.resolve(root,file); if(loaded.has(file))return loaded.get(file).exports
  const mod={exports:{}};loaded.set(file,mod)
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
  new Function('require','exports','module',code)(name=>{
    if(name in injected)return injected[name]
    if(name.startsWith('@/')||name.startsWith('.')){
      const base=name.startsWith('@/')?path.join(root,name.slice(2)):path.resolve(path.dirname(file),name)
      const resolved=[base,base+'.ts',base+'.tsx',path.join(base,'index.ts')].find(x=>fs.existsSync(x)&&fs.statSync(x).isFile())
      if(resolved?.endsWith('.ts')||resolved?.endsWith('.tsx'))return load(resolved)
      if(resolved)return require(resolved)
    }
    return require(name)
  },mod.exports,mod)
  return mod.exports
}
const catalog=load('lib/shop-catalog.ts')
const luna=load('lib/luna.ts')
const art=load('lib/arena-presentation.ts')
const assets=fs.readdirSync(path.join(root,'public/arenas')).filter(x=>/\.(jpe?g|jfif|png)$/i.test(x))
assert.equal(assets.length,51)
for(const name of assets){
  const a=art.getArenaPresentation('/arenas/'+name)
  assert(a.known,name);assert(a.aspect>0,name);assert(a.style['--arena-primary'].startsWith('#'),name);assert(/^\d+%$/.test(a.style['--arena-focal-x']),name)
  assert(fs.existsSync(path.join(root,'public',decodeURIComponent(a.stage))),name)
}
const founderPrice=50000
assert.equal(luna.LUNA_PRICE,founderPrice)
assert.equal(Math.max(...luna.CALL_CONTACTS.map(c=>c.price)),founderPrice)
assert(luna.CALL_CONTACTS.filter(c=>!luna.isFounderContact(c)).every(c=>c.price<founderPrice))
assert.equal(luna.CALL_CONTACTS.length,27);assert.equal(new Set(luna.CALL_CONTACTS.map(c=>c.id)).size,27); for(const c of luna.CALL_CONTACTS){assert(fs.existsSync(path.join(root,'public',luna.callPortrait(c))));assert.equal(catalog.getShopCatalogItem(c.id).priceCoins,c.price);assert(Number.isSafeInteger(c.price)&&c.price>0);assert.equal(catalog.getShopCatalogItem(c.id).asset,luna.callPortrait(c));assert(catalog.getShopCatalogItem(c.id).unlimitedPurchases)}
assert.equal(new Set(luna.CALL_CONTACTS.map(c=>c.price)).size,27);assert.equal(luna.CALL_CONTACTS.filter(c=>c.caricature).length,26)
const price=id=>luna.getCallContact(id).price
const item=catalog.getShopCatalogItem(luna.LUNA_AID_ID)
assert.equal(item.rarity,"mythic");assert.equal(item.priceCoins,founderPrice);assert.equal(item.unlimitedPurchases,true);assert.equal(item.quantity,1)
assert.equal(item.maxOwned,undefined);assert.equal(item.purchaseLimit24h,undefined)
for(const aid of catalog.AID_SHOP_ITEMS.filter(x=>!luna.isCallContact(x.id)))assert(!aid.unlimitedPurchases&&aid.maxOwned>0&&aid.purchaseLimit24h>0)
assert(new Set(assets.map(name=>art.getArenaPresentation('/arenas/'+name).style['--arena-focal-x'])).size>15,'Arena-specific portrait framing')
const docs=new Map([['users/player',{coins:founderPrice*10,inventory:{AID_009:71}}],['lunaInventory/player',{quantity:71}],['aid_purchase_limits/player_AID_009',{purchases:Array.from({length:20},()=>({timestampMs:Date.now(),purchaseCount:1}))}]])
let n=0,limitReads=0,limitWrites=0
const snap=p=>({exists:docs.has(p),data:()=>structuredClone(docs.get(p))})
function ref(p){return {path:p,id:p.split('/').pop(),collection:n=>({doc:id=>ref(p+'/'+n+'/'+id)}),get:async()=>{if(p.includes('aid_purchase_limits/player_AID_009'))limitReads++;return snap(p)}}}
function set(p,values){const obj=structuredClone(docs.get(p)||{});for(const [k,v] of Object.entries(values)){const parts=k.split('.');let cur=obj;for(const part of parts.slice(0,-1)){cur[part]??={};cur=cur[part]}cur[parts.at(-1)]=v}docs.set(p,obj)}
const db={collection:name=>({doc:id=>ref(name+'/'+(id||'tx-'+(++n))),where(){return this},limit(){return this},get:async()=>({empty:true})}),runTransaction:async(fn)=>{
 const writes=[];const tx={get:async r=>r.get(),set:(r,v)=>writes.push(()=>{if(r.path.includes('aid_purchase_limits/player_AID_009'))limitWrites++;set(r.path,v)}),update:(r,v)=>writes.push(()=>set(r.path,v))}
 const result=await fn(tx);writes.forEach(f=>f());return result
}}
Object.assign(injected,{
 'next/server':{NextResponse:{json:(body,init)=>Response.json(body,init)}},
 '@/lib/firebase-admin':{getAdminFirestore:()=>db,hasAdminCredentials:()=>true},
 '@/lib/exclusive-session':{verifyPlayerSession:async req=>req.headers.get('authorization')?{uid:'player'}:null},
 'firebase-admin/firestore':{FieldValue:{serverTimestamp:()=>1,increment:x=>x,arrayUnion:x=>x}},
 '@/lib/economy-helpers':{extractUserCoins:data=>data.coins,getCanonicalBalancePayload:coins=>({coins})}
})
const route=load('app/api/shop/purchase/route.ts')
async function run(){
 const req=(expectedPriceCoins=founderPrice,contactId=luna.LUNA_AID_ID,idempotencyKey)=>new Request('https://localhost/api/shop/purchase',{method:'POST',headers:{authorization:'player','content-type':'application/json'},body:JSON.stringify({productId:contactId,price:1,priceCoins:1,expectedPriceCoins,idempotencyKey})})
 const stale=await route.POST(req(10000));assert.equal(stale.status,409);assert.equal(docs.get('users/player').coins,founderPrice*10)
 for(let i=0;i<10;i++){
  const r=await route.POST(req()),data=await r.json();assert.equal(r.status,200,JSON.stringify(data));assert.equal(data.deducted,founderPrice);assert.equal(data.stock,72+i);assert.equal(data.maxOwned,null);assert.equal(data.purchaseLimit24h,null);assert.equal(data.remainingPurchases24h,null);assert(data.unlimitedPurchases)
 }
 assert.equal(docs.get('users/player').coins,0);assert.equal(docs.get('lunaInventory/player').quantity,81)
 const rejected=await route.POST(req());assert.equal((await rejected.json()).error.code,'INSUFFICIENT_BALANCE')
 const status=await route.GET(new Request('https://localhost/api/shop/purchase',{headers:{authorization:'player'}})),s=(await status.json()).aids[luna.LUNA_AID_ID]
 assert.equal(s.stock,81);assert.equal(s.maxOwned,null);assert.equal(s.purchaseLimit24h,null);assert(!s.isStockFull&&!s.is24hLimitReached)
 docs.get('users/player').coins=2*price('AID_010')+price('AID_011')
 assert.equal((await route.POST(req(1,'AID_010'))).status,409)
 assert.equal((await route.POST(req(10000,'AID_010'))).status,409)
 let bought=await (await route.POST(req(price('AID_010'),'AID_010'))).json();assert.equal(bought.stock,1);assert.equal(bought.deducted,price('AID_010'))
 bought=await (await route.POST(req(price('AID_011'),'AID_011'))).json();assert.equal(bought.stock,1);assert.equal(bought.deducted,price('AID_011'))
 bought=await (await route.POST(req(price('AID_010'),'AID_010'))).json();assert.equal(bought.stock,2)
 assert.equal(docs.get('lunaInventory/player').quantity,81);assert.deepEqual(docs.get('lunaInventory/player').contacts,{AID_010:2,AID_011:1})
 const updated=(await (await route.GET(new Request('https://localhost/api/shop/purchase',{headers:{authorization:'player'}}))).json()).aids
 assert.equal(updated.AID_010.stock,2);assert.equal(updated.AID_011.stock,1);assert.equal(updated.AID_009.stock,81)
 assert.equal(docs.get('users/player').coins,0)
 docs.get('users/player').coins=price('AID_012')-1
 assert.equal((await (await route.POST(req(price('AID_012'),'AID_012'))).json()).error.code,'INSUFFICIENT_BALANCE')
 docs.get('users/player').coins=price('AID_012')
 const repeatKey='same-purchase-contact-test'
 const first=await (await route.POST(req(price('AID_012'),'AID_012',repeatKey))).json();assert.equal(first.deducted,price('AID_012'))
 const retry=await (await route.POST(req(price('AID_012'),'AID_012',repeatKey))).json();assert.equal(retry.deducted,0);assert.equal(retry.stock,1);assert.equal(retry.idempotent,true)
 assert.equal(docs.get('users/player').coins,0);assert.equal(docs.get('lunaInventory/player').contacts.AID_012,1)
 assert.equal((await route.POST(req(price('AID_013'),'AID_013',repeatKey))).status,400)
 // Validate the canonical transaction for every contact, with a forged body
 // price of one coin, exact funds, and a distinct idempotency key.
 for(const c of luna.CALL_CONTACTS){
   docs.get('users/player').coins=c.price
   const before=luna.readCallStock(docs.get('lunaInventory/player'),c.id)
   const purchase=await route.POST(req(c.price,c.id,'all-contacts-'+c.id))
   const data=await purchase.json()
   assert.equal(purchase.status,200,JSON.stringify(data))
   assert.equal(data.deducted,c.price);assert.equal(data.stock,before+1)
   assert.equal(docs.get('users/player').coins,0)
 }
 assert.equal(limitReads,0);assert.equal(limitWrites,0)
 console.log('PASS: 51 arena profiles; 10 successive real route purchase simulations above old stock/day caps; 27 distinct canonical contact prices, balance rejection, no limit history writes, existing inventory preserved.')
}
run().catch(e=>{console.error(e);process.exitCode=1})
