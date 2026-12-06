const assert = require('node:assert/strict')
const fs = require('node:fs'), ts = require('typescript'), path = require('node:path')
const root = path.resolve(__dirname, '..')
require.extensions['.ts'] = (m,f) => m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,f)
const { walletSessionUid, walletView, walletScopeIsCurrent, clearForeignAccountCache } = require('../lib/wallet-session')
const alice={uid:'alice'}, bob={uid:'bob'}, guest={uid:null}, a={uid:'alice'}, b={uid:'bob'}, aAgain={uid:'alice'}
const old={scope:a,coins:999956398,loaded:true}
assert.equal(walletSessionUid(false,alice,'alice'),null)
assert.equal(walletSessionUid(true,null,null),null)
assert.equal(walletSessionUid(true,{...alice,isAnonymous:true},'alice'),null)
assert.equal(walletSessionUid(true,alice,'bob'),null)
assert.equal(walletSessionUid(true,alice,'alice'),'alice')
assert.deepEqual(walletView(a,old),{coins:999956398,loaded:true})
assert.deepEqual(walletView(guest,old),{coins:0,loaded:true})
assert.deepEqual(walletView(b,old),{coins:0,loaded:false})
assert.deepEqual(walletView(aAgain,old),{coins:0,loaded:false})
assert.equal(walletScopeIsCurrent(a,guest,null),false)
assert.equal(walletScopeIsCurrent(a,b,'bob'),false)
assert.equal(walletScopeIsCurrent(a,aAgain,'alice'),false)
assert.equal(walletScopeIsCurrent(a,a,'bob'),false)
assert.equal(walletScopeIsCurrent(b,b,'bob'),true)
assert.deepEqual(walletView(b,{scope:b,coins:170,loaded:true}),{coins:170,loaded:true})

for (const uid of [null,'bob','alice']) {
  const values = new Map(Object.entries({cached_uid:'alice',user_coins:'999956398',user_euros:'999956398',user_xp:'267400',user_display_name:'Alice',pending_xp_alice:'match receipt',theme:'gold'}))
  clearForeignAccountCache({getItem:k=>values.get(k)??null,removeItem:k=>values.delete(k)}, uid)
  assert.ok(!values.has('user_coins')&&!values.has('user_euros'))
  assert.equal(values.has('user_xp'),uid==='alice')
  assert.equal(values.has('user_display_name'),uid==='alice')
  assert.equal(values.get('pending_xp_alice'),'match receipt')
  assert.equal(values.get('theme'),'gold')
}

function source(file){return fs.readFileSync(path.join(root,file),'utf8')}
const provider=source('context/economy-context.tsx')
assert.ok(provider.includes('snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites'))
assert.ok(provider.includes('isCurrent(scope)'))
assert.ok(!provider.includes("window.addEventListener('balance_updated'"))
assert.ok(!provider.includes('localStorage.getItem'))
assert.ok(provider.includes('runTransaction'))
assert.ok(source('components/site-header.tsx').includes('{canSeeVault && <Link'))
assert.ok(source('components/site-header.tsx').includes('{canSeeVault && <div'))
assert.ok(source('app/perfil/page.tsx').includes('coins: userCoins, isLoaded: walletLoaded'))
for(const dir of ['app','components','context','lib']){
  for(const entry of fs.readdirSync(path.join(root,dir),{recursive:true})){
    if(!/\.(tsx?|jsx?)$/.test(entry))continue
    const text=source(dir+'/'+entry)
    assert.ok(!/localStorage\.(getItem|setItem)\(\s*['"]user_(coins|euros)['"]/.test(text), 'Unowned wallet cache in '+entry)
  }
}
console.log('PASS: guest, anonymous, loading, same-account re-login, account switching, stale callbacks, cache migration, pending XP preservation, private wallet source.')
