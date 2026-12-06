/** Deterministic UI regression: short checks, visibility, prolonged recovery.
 * No accounts, production data or network requests are used. */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')

function load(file, dependencies = {}) {
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX }
  }).outputText
  const module = { exports: {} }
  new Function('require', 'exports', 'module', code)(name => name in dependencies ? dependencies[name] : require(name), module.exports, module)
  return module.exports
}

const recovery = load('lib/session-recovery.ts')
const authProvider = fs.readFileSync(path.join(root, 'components/auth-provider.tsx'), 'utf8')
assert(!authProvider.includes('A verificar a sessão…'), 'The original full-screen session modal must not return')
assert(authProvider.includes('inert={Boolean(sessionGate)}'), 'Actual unverified/stale sessions still cannot interact')
assert(authProvider.includes('shouldCheckSessionOnForeground(getSessionConfirmedAt(user.uid), sessionLockedRef.current)'), 'Fresh leases skip redundant foreground checks')

let now = 0, id = 0, gate = null, rendered, state = false, previous, cleanup, pendingEffect
let retryClicks = 0, logoutClicks = 0
const timers = new Map(), listeners = new Set()
const originalTimeout = global.setTimeout, originalClearTimeout = global.clearTimeout
global.setTimeout = (fn, delay) => { timers.set(++id, { fn, at: now + delay }); return id }
global.clearTimeout = n => timers.delete(n)
global.document = {
  visibilityState: 'visible',
  addEventListener(type, fn) { if (type === 'visibilitychange') listeners.add(fn) },
  removeEventListener(type, fn) { if (type === 'visibilitychange') listeners.delete(fn) }
}
const { SessionConnectionNotice } = load('components/session-connection-notice.tsx', {
  '@/lib/session-recovery': recovery,
  './session-connection-notice.module.css': { __esModule: true, default: {} },
  react: {
    useState() { return [state, value => { state = value }] },
    useEffect(effect, dependencies) {
      if (previous !== dependencies[0]) {
        previous = dependencies[0]
        pendingEffect = effect
      }
    }
  }
})
function render(nextGate = gate) {
  gate = nextGate
  rendered = SessionConnectionNotice({ gate, onRetry: () => retryClicks++, onLogout: () => logoutClicks++ })
  if (pendingEffect) {
    cleanup?.()
    const effect = pendingEffect
    pendingEffect = undefined
    cleanup = effect()
    rendered = SessionConnectionNotice({ gate, onRetry: () => retryClicks++, onLogout: () => logoutClicks++ })
  }
  return rendered
}
function tick(ms) {
  const target = now + ms
  while (true) {
    const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0]
    if (!next || next[1].at > target) break
    now = next[1].at
    timers.delete(next[0])
    next[1].fn()
  }
  now = target
  return render()
}
function visible(value) {
  document.visibilityState = value
  for (const listener of listeners) listener()
  return render()
}
function walk(tree, fn) {
  if (!tree) return
  if (Array.isArray(tree)) { tree.forEach(child => walk(child, fn)); return }
  if (typeof tree !== 'object') return
  fn(tree)
  walk(tree.props?.children, fn)
}
try {
  assert.equal(render(null), null)
  assert.equal(render('checking'), null)
  assert.equal(tick(2999), null)
  assert.equal(render(null), null)
  assert.equal(tick(1000), null, 'A short restore must never leave a late pop-up')
  assert.equal(render('checking'), null)
  assert.equal(tick(1000), null)
  assert.equal(render('unavailable'), null)
  assert.equal(tick(1999), null)
  assert.equal(tick(1).type, 'aside', 'A sustained interruption uses a compact non-modal notice')
  assert.equal(rendered.props['data-session-connection-notice'], 'quiet-v1')
  let statuses = 0, retry, logout
  walk(rendered, el => {
    assert.notEqual(el.props?.role, 'dialog')
    assert.notEqual(el.props?.['aria-modal'], true)
    assert.notEqual(el.props?.autoFocus, true)
    if (el.props?.role === 'status') statuses++
    if (el.type === 'button' && el.props.children === 'Tentar novamente') retry = el.props.onClick
    if (el.type === 'button' && el.props.children === 'Terminar sessão') logout = el.props.onClick
  })
  assert.equal(statuses, 1)
  retry(); logout()
  assert.equal(retryClicks, 1); assert.equal(logoutClicks, 1)
  assert.equal(render('unavailable').type, 'aside', 'Repeated retries should not restart the notice')
  assert.equal(visible('hidden'), null)
  assert.equal(tick(10000), null)
  assert.equal(visible('visible'), null)
  assert.equal(tick(2999), null, 'No surprise notice on returning to the app')
  assert.equal(tick(1).type, 'aside')
  assert.equal(render(null), null, 'Recovery is automatically dismissed')
  assert.equal(timers.size, 0)
  console.log('PASS: silent short checks, delayed non-modal recovery, retry/logout actions, background visibility and automatic dismissal.')
} finally {
  cleanup?.()
  global.setTimeout = originalTimeout
  global.clearTimeout = originalClearTimeout
  delete global.document
}
