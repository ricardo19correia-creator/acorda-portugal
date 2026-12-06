/** Billing regression tests. No real payment requests, credentials or Firestore writes. */
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
function load(file, mocks) {
  const code = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  const mod = { exports: {} }
  new Function('require', 'exports', 'module', code)(id => Object.hasOwn(mocks, id) ? mocks[id] : require(id), mod.exports, mod)
  return mod.exports
}
const next = { NextResponse: { json: (body, init) => Response.json(body, init) } }
const catalog = { getVipProductById: () => ({name: 'Test Product', priceEUR: 1}) }
const timestamp = { FieldValue: { serverTimestamp: () => 1 } }
;(async () => {
  let retrieved = 0, owner = 'buyer'
  const snapshot = { exists: true, data: () => ({ status: 'active', serialNumber: 'test-serial' }) }
  const ref = { get: async () => snapshot, collection: () => ref, doc: () => ref }
  const status = load('app/api/checkout/status/route.ts', {
    'next/server': next,
    '@/lib/exclusive-session': { verifyPlayerSession: async r => r.headers.has('authorization') ? {uid: r.headers.get('authorization')} : null },
    '@/lib/stripe': { isStripeConfigured: () => true, getStripeInstance: () => ({checkout:{sessions:{retrieve:async () => { retrieved++; return {client_reference_id:owner, metadata:{productId:'test'},payment_status:'paid'} }}}}) },
    '@/src/data/vipCatalog': catalog,
    '@/lib/firebase-admin': {getAdminFirestore:()=>ref},
  })
  const req = uid => new Request('https://localhost/api/checkout/status?session_id=test', {headers: uid ? {authorization:uid} : {}})
  assert.equal((await status.GET(req())).status, 401)
  assert.equal(retrieved, 0)
  assert.equal((await status.GET(req('other'))).status, 403)
  const ok = await status.GET(req('buyer'))
  assert.equal(ok.status, 200); assert.equal((await ok.json()).serialNumber, 'test-serial'); assert.match(ok.headers.get('cache-control'), /no-store/)
  owner = undefined
  assert.equal((await status.GET(req('buyer'))).status, 403)
  console.log('PASS: checkout requires verified session before Stripe access, rejects another UID and missing owner, identity-private response.')
  let signedCalls = 0
  function webhook(secret) {
    return load('app/api/webhook/stripe/route.ts', {
      'next/server':next, '@/src/data/vipCatalog':catalog,
      '@/lib/firebase-admin':{getAdminFirestore:()=>{throw Error('Unexpected Firestore access')}},
      'firebase-admin/firestore':timestamp,
      '@/lib/stripe':{ STRIPE_WEBHOOK_SECRET:secret, getStripeInstance:()=>({webhooks:{constructEvent:(_body,sig)=>{signedCalls++; if(sig!=='valid')throw Error('invalid');return {type:'ignored'} }}})}
    })
  }
  const stripeReq = sig => new Request('https://localhost/webhook',{method:'POST',headers:{'x-test-suite':'true', ...(sig?{'stripe-signature':sig}:{})}, body:'{"type":"checkout.session.completed"}'})
  assert.equal((await webhook('').POST(stripeReq())).status,400)
  assert.equal(signedCalls,0)
  assert.equal((await webhook('secret').POST(stripeReq('fake'))).status,400)
  assert.equal((await webhook('secret').POST(stripeReq('valid'))).status,200)
  console.log('PASS: unsigned QA-header and invalid Stripe signatures rejected, valid irrelevant event acknowledged.')
  let state='PURCHASED', exists=true, productId='acordas_500', revoked=false, updates=0, checks=0
  const packageName='pt.acordaportugal.app'
  const rtdn=load('app/api/billing/google-play/rtdn/route.ts',{
    'next/server':next, 'firebase-admin/firestore':timestamp,
    '@/config/google-play-products':{GOOGLE_PLAY_PACKAGE_NAME:packageName,isValidGooglePlayProduct:sku=>sku==='acordas_500'},
    '@/lib/google-play-server':{verifyGooglePlayPurchaseToken:async()=>{checks++;return {purchaseState:state}},maskToken:()=>'<masked>',logGooglePlayEvent:()=>{}},
    '@/lib/firebase-admin':{getAdminFirestore:()=>({collection:()=>({doc:()=>({
      get:async()=>({exists,data:()=>({processed:true,productId,packageName,revoked})}),
      update:async v=>{assert.equal(v.revoked,true);updates++;revoked=true}
    })})})}
  })
  const message=(overrides={})=>new Request('https://localhost/rtdn',{method:'POST',body:JSON.stringify({message:{data:Buffer.from(JSON.stringify({packageName,oneTimeProductNotification:{notificationType:2,purchaseToken:'fake-test-token',sku:'acordas_500'},...overrides})).toString('base64')}})})
  await rtdn.POST(message({packageName:'foreign'})); assert.equal(checks,0)
  exists=false; await rtdn.POST(message()); assert.equal(checks,0)
  exists=true; productId='other'; await rtdn.POST(message()); assert.equal(checks,0)
  productId='acordas_500'; await rtdn.POST(message()); assert.equal(updates,0)
  state='PENDING'; await rtdn.POST(message()); assert.equal(updates,0)
  state='UNSPECIFIED'; assert.equal((await rtdn.POST(message())).status,503); assert.equal(updates,0)
  state='CANCELED'; assert.equal((await rtdn.POST(message())).status,200); assert.equal(updates,1)
  await rtdn.POST(message()); assert.equal(updates,1)
  console.log('PASS: forged RTDN cannot revoke purchased/pending or unrelated/missing documents; unavailable API retries; confirmed cancel is idempotent.')
})().catch(err=>{console.error(err);process.exitCode=1})
