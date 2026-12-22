// The closed-test notice reflects an actual purchase guard, not just disabled visuals.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const originalLoad = Module._load
let serverCalls = 0
const unexpected = () => { serverCalls++; throw new Error('Checkout tried to charge or access the database') }
Module._load = function (name, parent, main) {
  if (name === '@/lib/firebase-admin') return { getAdminFirestore: unexpected, getAdminAuth: unexpected }
  if (name === '@/lib/exclusive-session') return { verifyPlayerSession: unexpected }
  if (name === '@/lib/stripe') return { getStripeInstance: unexpected, isStripeConfigured: unexpected }
  if (name === '@/src/data/vipCatalog') return { getVipProductById: unexpected }
  if (name === '@/lib/shop-catalog') return { getShopCatalogItem: unexpected }
  if (name.startsWith('@/')) name = path.join(root, name.slice(2))
  return originalLoad.call(this, name, parent, main)
}
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, f)
delete process.env.NEXT_PUBLIC_REAL_MONEY_PURCHASES_ENABLED
const { REAL_MONEY_PURCHASES_ENABLED } = require('../config/real-money-purchases')
const { googlePlayBillingService } = require('../lib/google-play-billing')
const { POST } = require('../app/api/checkout/route')
;(async () => {
  assert.equal(REAL_MONEY_PURCHASES_ENABLED, false)
  let calls = { initialize:0, purchase:0, restore:0, verify:0 }
  googlePlayBillingService.initialize = async () => { calls.initialize++; return true }
  googlePlayBillingService.isSupported = true
  googlePlayBillingService.nativePurchasesPlugin = {
    purchaseProduct: async () => { calls.purchase++; throw new Error('Native purchase must not open') },
    restorePurchases: async () => { calls.restore++ },
    getPurchases: async () => ({ purchases: [{ productId:'acordas_500', purchaseToken:'previous-token' }] }),
  }
  googlePlayBillingService.verifyPurchaseWithBackend = async (productId, token, uid) => {
    calls.verify++
    assert.deepEqual([productId, token, uid], ['acordas_500', 'previous-token', 'mock-player'])
    return { success:true, productId, acordasGranted:500, state:'SUCCESS' }
  }
  const blocked = await googlePlayBillingService.purchaseProduct('acordas_500','mock-player')
  assert.equal(blocked.success, false)
  assert.equal(blocked.acordasGranted, 0)
  assert.match(blocked.message, /ainda não estão disponíveis/)
  assert.deepEqual(calls, { initialize:0, purchase:0, restore:0, verify:0 })
  const previous = await googlePlayBillingService.restorePurchases('mock-player')
  assert.deepEqual(previous, { restoredCount:1, acordasGrantedTotal:500, errors:[] })
  const webCheckout = await POST(new Request('https://acordaportugal.pt/api/checkout', { method:'POST', body:'{"productId":"mock-vip"}' }))
  assert.equal(webCheckout.status, 503)
  assert.equal((await webCheckout.json()).error.code, 'REAL_MONEY_PURCHASES_DISABLED')
  assert.equal(serverCalls, 0)
  const shop = fs.readFileSync(path.join(root,'app/loja/page.tsx'),'utf8')
  assert.match(shop, /disabled=\{!REAL_MONEY_PURCHASES_ENABLED \|\| Boolean\(isPurchasingId\)\}/)
  assert.match(shop, /if \(!REAL_MONEY_PURCHASES_ENABLED\) \{\s*showToast\(REAL_MONEY_PURCHASES_UNAVAILABLE/)
  assert.match(shop, /onClick=\{handleRestorePurchases\} disabled=\{isRestoring\}/)
  const purchase = fs.readFileSync(path.join(root,'app/api/shop/purchase/route.ts'),'utf8')
  assert.match(purchase, /if \(item.currency === 'real_eur' \|\| item.unlockType === 'vip'\) \{[\s\S]*?if \(!REAL_MONEY_PURCHASES_ENABLED\)/)
  console.log('PASS: new native and web real-money checkout blocked; native restoration of prior receipt stays available; purchase controls disabled; coin branch unchanged.')
})().catch(err => { console.error(err); process.exitCode = 1 })
