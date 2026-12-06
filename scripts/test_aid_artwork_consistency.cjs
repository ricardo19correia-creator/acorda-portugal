const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const sharp = require('sharp')
const root = path.resolve(__dirname, '..')
const cache = new Map()
const mockStyles = new Proxy({}, { get: (_, key) => key === '__esModule' ? false : String(key) })
function load(file, mocks = {}) {
  const name = path.resolve(root, file)
  if (cache.has(name)) return cache.get(name).exports
  const mod = { exports: {} }
  cache.set(name, mod)
  const { outputText } = ts.transpileModule(fs.readFileSync(name, 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  })
  new Function('require', 'module', 'exports', outputText)(id => {
    if (Object.hasOwn(mocks, id)) return mocks[id]
    if (id.endsWith('.module.css')) return mockStyles
    if (id.startsWith('.') || id.startsWith('@/')) {
      const base = id.startsWith('@/') ? path.resolve(root, id.slice(2)) : path.resolve(path.dirname(name), id)
      const target = [base, base+'.ts', base+'.tsx', path.join(base,'index.ts')].find(p=>fs.existsSync(p) && fs.statSync(p).isFile())
      if (target?.endsWith('.json')) return require(target)
      if (target) return load(target, mocks)
      throw Error('Unresolved '+id+' from '+name)
    }
    return require(id)
  }, mod, mod.exports)
  return mod.exports
}
const { AID_ARTWORK } = load('lib/aid-artwork.ts')
const { CANONICAL_AIDS } = load('lib/aid-service.ts', {
  '@/lib/session-manager': {}, '@/lib/economy': {}, '@/lib/powerup-helpers': {},
  '@/lib/duel': {}, '@/lib/firebase': {},
})
const { AID_SHOP_ITEMS, LEGACY_AID_ITEMS } = load('lib/shop-catalog.ts')
const { CALL_CONTACTS, callPortrait } = load('lib/luna.ts')
const { getVaultRewardPresentation } = load('components/vault/reward-presentation.ts')
const { QuizPowerUpsBar } = load('components/quiz/quiz-powerups-bar.tsx')
const { AidPreviewModal } = load('components/quiz/aid-preview-modal.tsx', {
  '@/lib/utils': { cn: (...args) => args.filter(Boolean).join(' ') },
})
const { ContactPortrait } = load('components/quiz/call-directory.tsx', {
  '@/lib/game-preferences': {},
})
const noop = () => {}
const render = (component, props) => renderToStaticMarkup(React.createElement(component, props))
const active = ['AID_002','AID_003','AID_004']
const assets = new Set()
async function main() {
  for (const id of Object.keys(AID_ARTWORK)) {
    const asset = AID_ARTWORK[id]
    assert.ok(fs.existsSync(path.join(root, 'public', asset)), asset)
    const product = [...AID_SHOP_ITEMS,...LEGACY_AID_ITEMS].find(a => a.id === id)
    assert.equal(product.asset, asset)
    if (!active.includes(id)) continue
    const metadata = Object.values(CANONICAL_AIDS).find(a=>a.canonicalId===id)
    assert.equal(metadata.image, asset)
    assert.equal(getVaultRewardPresentation({ type:'aid', aidId:id }).image, asset)
    assert.ok(render(AidPreviewModal,{ aid:metadata, stock:2, isOpen:true, isProcessing:false, onClose:noop,onConfirm:noop }).includes('src="'+asset+'"'))
    const image = await sharp(path.join(root,'public',asset)).metadata()
    assert.equal(image.format,'webp')
    assert.equal(image.hasAlpha,true)
    assert.equal(image.width,560)
    assert.equal(image.height,560)
    assets.add(asset)
  }
  assert.equal(assets.size,3)
  for(const state of [{},{used5050:true,usedPublicVote:true,isFrozen:true,freezeTimeLeft:9},{isProcessing:true},{stock5050:0,stockFreeze:0,stockPublicVote:0}]){
    const html = render(QuizPowerUpsBar, { stock5050:3,stockFreeze:2,stockPublicVote:1,used5050:false,onUse5050:noop,onUseFreeze:noop,onUsePublicVote:noop,onUseLuna:noop,...state })
    for(const id of active) assert.ok(html.includes('src="'+AID_ARTWORK[id]+'"'))
    assert.ok(html.includes('Ajuda do Público'))
    assert.ok(!html.includes('Pista Histórica'))
  }
  for(const contact of CALL_CONTACTS){
    const shop = AID_SHOP_ITEMS.find(a=>a.id===contact.id)
    assert.equal(shop.asset, callPortrait(contact))
    assert.ok(render(ContactPortrait,{contact}).includes('src="'+callPortrait(contact)+'"'))
  }
  console.log('PASS: shared artwork for 8 aids, all 3 active aid states, official vault rewards and '+CALL_CONTACTS.length+' call contacts.')
}
main().catch(e=>{console.error(e);process.exit(1)})
