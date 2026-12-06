/** Test the public presence dashboard using only synthetic account IDs. */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
function load(file, dependencies = {}) {
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  const module = { exports: {} }
  new Function('require', 'exports', 'module', code)(name => name in dependencies ? dependencies[name] : require(name), module.exports, module)
  return module.exports
}
const { VALID_DISTRICTS } = load('data/districts.ts')
const { filterActiveRealPlayers, OFFLINE_TTL_MS } = load('lib/presence-core.ts')
const { summarizePresence, filterPresencePlayers, playerTerritory } = load('lib/presence-dashboard.ts', { '@/data/districts': { VALID_DISTRICTS } })
const now = 1000000
function doc(userId, displayName, district, activity, lastSeen = now - 1000, props = {}) {
  return { userId, displayName, district, activity, online: true, isOnline: true, lastSeen, expiresAt: lastSeen + OFFLINE_TTL_MS, sessionId: 'test', ...props }
}
const docs = [
  doc('self', 'Rui', 'Vila Real', 'browsing'),
  doc('a', 'Álvaro', '  ACORES ', 'playing'),
  doc('b', 'Bia', 'Madeira', 'duel'),
  doc('c', 'Ana', 'Vila Real', 'duel'),
  doc('d', 'Mário', 'Portugal', 'browsing'),
  doc('a', 'Álvaro', 'Açores', 'playing', now - 2000),
  doc('old', 'Offline', 'Porto', 'playing', now - OFFLINE_TTL_MS),
  doc('no', 'Desligado', 'Lisboa', 'duel', now - 1000, { online: false }),
]
const state = filterActiveRealPlayers(docs, 'self', now)
assert.equal(state.humanOnline, 5)
const summary = summarizePresence(state.players)
assert.equal(summary.territories.length, 20)
assert.equal(summary.activeTerritories, 3)
assert.equal(summary.activityCounts.all, state.humanOnline)
assert.equal(summary.activityCounts.playing, state.playingCount)
assert.equal(summary.activityCounts.duel, state.duelCount)
assert.equal(summary.activityCounts.browsing, 2)
assert.equal(summary.territoryCounts['Vila Real'], 2)
assert.equal(summary.territoryCounts['Açores'], 1)
assert.equal(summary.territoryCounts.Madeira, 1)
assert.equal(summary.territoryCounts.unknown, 1)
assert.equal(summary.territoryCounts.Porto, 0)
assert.equal(summary.territories[0].district, 'Vila Real')
const filters = { activity: 'all', territory: 'all', query: '', currentUid: 'self' }
const list = f => filterPresencePlayers(state.players, { ...filters, ...f }).map(player => player.userId)
assert.deepEqual(list({}), ['self', 'a', 'c', 'b', 'd'], 'Self first; stable alphabetical order')
assert.deepEqual(list({ query: 'alvaro' }), ['a'])
assert.deepEqual(list({ query: 'acores' }), ['a'])
assert.deepEqual(list({ territory: 'Vila Real' }), ['self', 'c'])
assert.deepEqual(list({ territory: 'Vila Real', activity: 'duel' }), ['c'])
assert.deepEqual(list({ territory: 'Madeira', activity: 'playing' }), [])
assert.deepEqual(list({ territory: 'unknown' }), ['d'])
assert.deepEqual(list({ query: '   ' }), list({}))
assert.equal(playerTerritory(state.players.find(p => p.userId === 'd')), 'unknown')
const expired = filterActiveRealPlayers(docs, 'self', now + OFFLINE_TTL_MS)
assert.equal(expired.humanOnline, 0)
assert.equal(summarizePresence(expired.players).activeTerritories, 0)
for (const count of Object.values(summarizePresence([]).activityCounts)) assert.equal(count, 0)
console.log('PASS: exact live counts, no duplicate/expired accounts, mainland + islands, unknown territory, stable roster, accent-insensitive search, combined filters and real empty state.')
