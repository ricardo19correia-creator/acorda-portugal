const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

let auth = { authResolved: false, user: null, profile: null }
const authMock = { useAuth: () => auth }
const noop = () => {}

// Load the real TSX components with Firebase and navigation mocked so these
// checks never touch real accounts, Firestore, or the production economy.
function load(file, mocks) {
  const filename = path.resolve(__dirname, '..', file)
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  })
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', outputText)(
    id => Object.hasOwn(mocks, id) ? mocks[id] : require(id),
    mod,
    mod.exports,
  )
  return mod.exports
}

const gate = load('components/vault/VaultSessionOnly.tsx', {
  '@/components/auth-provider': authMock,
})
const vault = load('components/vault/InteractiveDailyVault.tsx', {
  '@/components/auth-provider': authMock,
  './VaultSessionOnly': gate,
  '@/lib/vault-service': { fetchVaultStatus: () => { throw Error('Unexpected request') } },
  '@/lib/sound-engine': {},
  '@/lib/utils': { cn: (...args) => args.filter(Boolean).join(' ') },
  'next/image': 'img',
  './VaultArtwork': { VaultArtwork: () => null },
  './VaultCinema': { VaultCinema: () => null },
  './VaultCinema.module.css': {},
})
const account = { uid: 'account-a', isAnonymous: false }
const anonymous = { uid: 'guest', isAnonymous: true }

for (const state of [
  { authResolved: false, user: null },
  { authResolved: false, user: account },
  { authResolved: true, user: null },
  { authResolved: true, user: anonymous },
]) {
  auth = state
  assert.equal(gate.hasVaultSession(auth), false)
  assert.equal(renderToStaticMarkup(React.createElement(gate.VaultSessionOnly, {}, 'Cofre')), '')
  for (const variant of ['home', 'page']) {
    assert.equal(vault.InteractiveDailyVault({ variant, isAuthenticated: true }), null)
  }
}

auth = { authResolved: true, user: account }
assert.equal(gate.hasVaultSession(auth), true)
assert.equal(renderToStaticMarkup(React.createElement(gate.VaultSessionOnly, {}, 'Cofre')), 'Cofre')
assert.equal(vault.InteractiveDailyVault({ variant: 'home' }).key, 'account-a')
assert.equal(vault.InteractiveDailyVault({ isAuthenticated: false }), null)
auth = { authResolved: true, user: { uid: 'account-b', isAnonymous: false } }
assert.equal(vault.InteractiveDailyVault({ variant: 'page' }).key, 'account-b')
auth = { authResolved: true, user: null }
assert.equal(vault.InteractiveDailyVault({ variant: 'home' }), null)

const { default: CofrePage } = load('app/cofre/page.tsx', {
  '@/components/auth-provider': authMock,
  '@/components/vault/VaultSessionOnly': gate,
  'next/navigation': { useRouter: () => ({ replace: noop }) },
  '@/components/site-header': { SiteHeader: () => null },
  '@/components/site-footer': { SiteFooter: () => null },
  '@/components/AppBackground': { AppBackground: () => null },
  '@/components/navigation/GlobalBackButton': { GlobalBackButton: () => null },
  '@/components/vault/DailyVaultView': { DailyVaultView: () => React.createElement('div', {}, 'Vault view') },
})
assert.equal(renderToStaticMarkup(React.createElement(CofrePage)), '')
auth = { authResolved: false, user: null }
assert.equal(renderToStaticMarkup(React.createElement(CofrePage)), '')
auth = { authResolved: true, user: account, profile: null }
assert.match(renderToStaticMarkup(React.createElement(CofrePage)), /Vault view/)
auth = { authResolved: true, user: null }
assert.equal(renderToStaticMarkup(React.createElement(CofrePage)), '')
console.log('PASS: pending auth, visitors, anonymous sessions, signed-in accounts, account switch, logout and direct route.')

const styles = new Proxy({}, { get: (_, key) => key === '__esModule' ? false : String(key) })
const cn = (...args) => args.filter(Boolean).join(' ')
const artwork = load('components/vault/VaultArtwork.tsx', {
  '@/lib/utils': { cn }, './VaultCinema.module.css': styles,
})
const presentation = load('components/vault/reward-presentation.ts', {'@/lib/aid-artwork': load('lib/aid-artwork.ts', {})})
const cinema = load('components/vault/VaultCinema.tsx', {
  '@/lib/utils': { cn }, './VaultCinema.module.css': styles,
  './VaultArtwork': artwork, './reward-presentation': presentation, 'react-dom': { createPortal: content => content },
})
const { OFFICIAL_VAULT_REWARDS } = load('lib/vault-config.ts', {})
global.document = { body: {} }
const expectedPrizes = {
  '50_ACORDAS': ['50-acordas.webp', 'coins-small'],
  '100_ACORDAS': ['100-acordas.webp', 'coins-stack'],
  '250_ACORDAS': ['250-acordas.webp', 'coins-casket'],
  '500_ACORDAS': ['500-acordas.webp', 'coins-jackpot'],
  'HELP_5050': ['ajuda-5050.webp', 'split'],
  'HELP_FREEZE_15': ['congelar-15s.webp', 'freeze'],
  'HELP_AUDIENCE': ['ajuda-publico.webp', 'audience'],
}
const images = new Set()
assert.equal(OFFICIAL_VAULT_REWARDS.length, 7)
assert.equal(OFFICIAL_VAULT_REWARDS.reduce((sum,r)=>sum+r.weight,0),100)
assert.equal(OFFICIAL_VAULT_REWARDS.reduce((sum,r)=>sum+r.day7Weight,0),100)
for (const reward of OFFICIAL_VAULT_REWARDS) {
  const html = renderToStaticMarkup(React.createElement(cinema.VaultCinema, {
    stage: 'JACKPOT_REVEAL', locks: 3, reward, streak: 7, special: true, reducedMotion: true, onCollect: noop,
  }))
  const visuals = presentation.getVaultRewardPresentation(reward)
  const [filename, effect] = expectedPrizes[reward.id]
  assert.equal(visuals.image, '/images/vault/rewards/'+filename)
  assert.equal(visuals.effect, effect)
  images.add(visuals.image)
  assert.ok(html.includes('src="'+visuals.image+'"'))
  assert.ok(html.includes('data-prize="'+effect+'"'))
  assert.ok(html.includes('data-reward-id="'+reward.id+'"'))
  assert.ok(fs.existsSync(path.resolve(__dirname, '../public', visuals.image.slice(1))))
  assert.match(html, /data-vault-design="tesouro-v6"/)
  assert.ok(html.includes('RECOMPENSA ESPECIAL'))
  assert.ok(html.includes('CONTINUAR'))
  assert.ok(html.includes(reward.type === 'acordas' ? '+' + reward.amount : reward.shortLabel))
  assert.ok(html.includes(reward.type === 'acordas' ? 'Adicionado à tua carteira' : 'Adicionado ao inventário'))
  assert.ok(!html.includes('class="prizeMotes"'))
  assert.ok(!html.includes('class="particles"'))
  const animated = renderToStaticMarkup(React.createElement(cinema.VaultCinema, {
    stage: 'JACKPOT_REVEAL', locks: 3, reward, streak: 1, special: false, reducedMotion: false, onCollect: noop,
  }))
  assert.ok(animated.includes('class="prizeMotes"'))
  assert.ok(animated.includes('class="particles"'))
  const particleCount = (animated.match(/--tx:/g) || []).length
  assert.equal(particleCount, visuals.particles)
}
assert.equal(images.size,7)
const custom = presentation.getVaultRewardPresentation({id:'100_ACORDAS',type:'acordas',amount:125})
assert.equal(custom.effect,'coins-stack')
assert.equal(presentation.getVaultRewardPresentation({id:'HELP_5050',type:'aid',aidId:'UNKNOWN'}).image,null)
for (const stage of ['CINEMA_FOCUS', 'RUMBLE', 'LOCK_SEQUENCE', 'DOOR_OPENING']) {
  const html = renderToStaticMarkup(React.createElement(cinema.VaultCinema, {
    stage, locks: stage === 'DOOR_OPENING' ? 3 : 1, reward: stage==='DOOR_OPENING'||stage==='LOCK_SEQUENCE' ? OFFICIAL_VAULT_REWARDS.find(r=>r.id==='HELP_FREEZE_15') : null, streak: 0, reducedMotion: true, onCollect: noop,
  }))
  assert.match(html, /data-reveal="false"/)
  assert.ok(!html.includes('ACORDAS RECEBIDAS'))
  assert.ok(!html.includes('CONTINUAR'))
  assert.ok(!html.includes('/images/vault/rewards/'))
  assert.ok(!html.includes('data-prize='))
  assert.ok(html.includes('data-reward="gold"'))
  assert.ok(html.includes('/images/vault/tesouro-nacional-closed-v6.webp'))
  assert.ok(html.includes('/images/vault/tesouro-nacional-open-v6.webp'))
  if(stage === 'DOOR_OPENING') assert.match(html, /data-open="true"/)
}
delete global.document
console.log('PASS: closed/charging/lock/open stages and all seven official reward presentations, with no simulated claim or real account.')

const compact = renderToStaticMarkup(React.createElement(artwork.VaultArtwork, { compact: true }))
assert.ok(compact.includes('/images/vault/tesouro-nacional-icon-v6.webp'))
assert.ok(!compact.includes('tesouro-nacional-open-v6.webp'))
assert.ok(!compact.includes('tesouro-nacional-closed-v6.webp'))
for (const state of ['icon', 'closed', 'open']) assert.ok(fs.existsSync(path.resolve(__dirname, '../public/images/vault/tesouro-nacional-'+state+'-v6.webp')))
console.log('PASS: new compact icon and matching closed/open artwork, without loading ceremony art in the lobby.')
