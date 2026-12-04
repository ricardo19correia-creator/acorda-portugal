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
