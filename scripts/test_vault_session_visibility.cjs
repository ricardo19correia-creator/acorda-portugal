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

const styles = new Proxy({}, { get: (_, key) => String(key) })
const cn = (...args) => args.filter(Boolean).join(' ')
const artwork = load('components/vault/VaultArtwork.tsx', {
  '@/lib/utils': { cn }, './VaultCinema.module.css': styles,
})
const cinema = load('components/vault/VaultCinema.tsx', {
  '@/lib/utils': { cn }, './VaultCinema.module.css': styles,
  './VaultArtwork': artwork, 'react-dom': { createPortal: content => content },
})
const { OFFICIAL_VAULT_REWARDS } = load('lib/vault-config.ts', {})
global.document = { body: {} }
for (const reward of OFFICIAL_VAULT_REWARDS) {
  const html = renderToStaticMarkup(React.createElement(cinema.VaultCinema, {
    stage: 'JACKPOT_REVEAL', locks: 3, reward, streak: 7, special: true, reducedMotion: true, onCollect: noop,
  }))
  assert.match(html, /data-vault-design="tesouro-v3"/)
  assert.ok(html.includes('RECOMPENSA ESPECIAL'))
  assert.ok(html.includes('CONTINUAR'))
  assert.ok(html.includes(reward.type === 'acordas' ? '+' + reward.amount : reward.shortLabel))
  assert.ok(html.includes(reward.type === 'acordas' ? 'Adicionado à tua carteira' : 'Adicionado ao inventário'))
  assert.ok(!html.includes('particleBurst'))
}
for (const stage of ['CINEMA_FOCUS', 'RUMBLE', 'LOCK_SEQUENCE', 'DOOR_OPENING']) {
  const html = renderToStaticMarkup(React.createElement(cinema.VaultCinema, {
    stage, locks: stage === 'DOOR_OPENING' ? 3 : 1, reward: null, streak: 0, reducedMotion: true, onCollect: noop,
  }))
  assert.match(html, /data-reveal="false"/)
  assert.ok(!html.includes('ACORDAS RECEBIDAS'))
  assert.ok(!html.includes('CONTINUAR'))
  if(stage === 'DOOR_OPENING') assert.match(html, /data-open="true"/)
}
delete global.document
console.log('PASS: closed/charging/lock/open stages and all seven official reward presentations, with no simulated claim or real account.')
