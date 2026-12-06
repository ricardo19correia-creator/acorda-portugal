// Local regression tests; no Firebase credentials, no real player/account writes.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const originalLoad = Module._load
let mockAdmin
Module._load = function (name, parent, main) {
  if (name === '@/lib/firebase-admin') return mockAdmin
  if(name==='@/lib/exclusive-session')return {verifyPlayerSession:async (req, token) => mockAdmin.getAdminAuth().verifyIdToken(token || req.headers.get('authorization')?.replace(/^Bearer /i,''))}
  if (name.startsWith('@/')) name = path.join(root, name.slice(2))
  return originalLoad.call(this, name, parent, main)
}
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, filename)

const { summarizeRealDuels, achievementStatuses, readCategoryStats, longestCorrectStreak } = require('../lib/achievement-progress.ts')
const { ACHIEVEMENTS_LIST } = require('../data/achievements.ts')
const { resolveTitle } = require('../lib/titles.ts')
const player = (uid, district = 'Porto', answers = []) => ({ uid, district, playerType: 'human', answers })
const match = (id, winner, district = 'Lisboa', extra = {}) => ({ id, data: { status: 'finished', playerA: player('alice'), playerB: player('bob', district), winnerUid: winner, ...extra } })
const wins = Array.from({ length: 5 }, (_, i) => match('win' + i, 'alice', i % 2 ? 'Braga' : 'Lisboa'))
const history = summarizeRealDuels('alice', [
  ...wins, wins[0], match('loss', 'bob', 'Évora'), match('draw', null, 'Açores'),
  match('unfinished', 'alice', 'Viseu', { status: 'playing' }),
  match('bot', 'alice', 'Faro', { playerB: { uid: 'bot_FAKE', district: 'Faro' } }),
  match('unrelated', 'bob', 'Beja', { playerA: player('charlie') }),
  match('invalid-winner', 'fake', 'Guarda'), match('self', 'alice', 'Porto', { playerB: player('alice') }),
])
assert.equal(history.duelsWon, 5)
assert.equal(history.districtsFaced, 4)
assert.equal(longestCorrectStreak([true,true,false,true,true,true].map(isCorrect => ({isCorrect}))), 3)
const by = (records, id) => records.find(a => a.id === id)
const base = { gamesPlayed: 99, wins: 99, wins1v1: 99, stats: { duelsWon: 99 }, questionsAnswered: 100, correctAnswers: 30, bestStreak: 2, districtGamesPlayed: 1, claimedAchievements: {}, coins: 300, xp: 0 }
const statuses = achievementStatuses(base, { ...history, nationalRank: null }, 300, 0)
assert.equal(by(statuses, 'ach_terror_dos_duelos').currentProgress, 5)
assert.equal(by(statuses, 'ach_terror_dos_duelos').canClaim, false)
assert.equal(by(statuses, 'ach_gladiador_iberico').canClaim, true)
assert.equal(by(statuses, 'ach_sabio_nacao').currentProgress, 30)
assert.equal(by(statuses, 'ach_orgulho_distrital').currentProgress, 1)
const legacy = achievementStatuses({ ...base, 'claimedAchievements.ach_terror_dos_duelos': true }, { ...history, nationalRank: null }, 300, 0)
assert.equal(by(legacy, 'ach_terror_dos_duelos').isClaimed, true)
assert.equal(by(legacy, 'ach_terror_dos_duelos').isCompleted, false)
const cat = { totalQuestions: 20, correctAnswers: 12, gamesPlayed: 2, score: 1200 }
assert.equal(readCategoryStats({ categoryStats: { historia: cat }, 'categoryStats.historia': cat }).historia.correctAnswers, 12)
assert.equal(readCategoryStats({ 'categoryStats.historia': cat }).historia.gamesPlayed, 2)
const bank = achievementStatuses(base, { ...history, nationalRank: null }, 0, 0, { ach_poupador_nacional: true })
assert.equal(by(bank, 'ach_poupador_nacional').canClaim, true)
for (const item of ACHIEVEMENTS_LIST) if (item.reward.title) assert.ok(resolveTitle(item.reward.title), item.reward.title)

// Mock Firestore transactions, serializing simultaneous requests to simulate
// Firestore's conflict retry. Assert server API eligibility and atomic payout.
const data = new Map([['users/alice', { ...base }]])
const docs = wins.map(x => ({ id: x.id, data: () => x.data }))
const docRef = p => ({ path: p, collection: name => collection(p + '/' + name) })
const collection = (p, clauses = []) => ({
  path: p, clauses, doc: id => docRef(p + '/' + id),
  where: (...v) => collection(p, [...clauses, v]), orderBy: () => collection(p, clauses), limit: () => collection(p, clauses),
})
let queue = Promise.resolve()
const db = {
  collection,
  runTransaction(fn) {
    const next = queue.then(async () => {
      const writes = []
      const result = await fn({
        get: async ref => {
          if (ref.path === 'duels') {
            const field = ref.clauses[0][0]
            const selected = docs.filter(d => d.data()[field.split('.')[0]].uid === 'alice')
            return { docs: selected, size: selected.length }
          }
          if (ref.path === 'publicProfiles') return { docs: [], size: 0 }
          return { exists: data.has(ref.path), data: () => data.get(ref.path) }
        },
        update: (ref, payload) => writes.push(() => {
          const doc = structuredClone(data.get(ref.path))
          for (const [k,v] of Object.entries(payload)) {
            if (k === 'unlockedAchievements' || k === 'updatedAt' || k === 'inventory.titles' || k === 'ownedTitleIds') continue
            const fields = k.split('.'); let cur = doc
            for (const key of fields.slice(0,-1)) cur = cur[key] ||= {}
            cur[fields.at(-1)] = v
          }
          data.set(ref.path, doc)
        }),
        set: (ref, payload) => writes.push(() => data.set(ref.path, { ...(data.get(ref.path) || {}), ...payload })),
      })
      writes.forEach(write => write())
      return result
    })
    queue = next.catch(() => {})
    return next
  }
}
mockAdmin = { getAdminAuth: () => ({ verifyIdToken: async token => token === 'valid' ? { uid: 'alice', firebase: { sign_in_provider: 'password' } } : null }), getAdminFirestore: () => db }
const { GET, POST } = require('../app/api/achievements/route.ts')
const req = (id, token = 'valid') => new Request('http://localhost/api/achievements', { method: id ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, ...(id ? { body: JSON.stringify({ achievementId: id, coins: 999999, uid: 'other' }) } : {}) })
;(async () => {
  assert.equal((await GET(req(null, 'bad'))).status, 401)
  const initial = await (await GET(req())).json()
  assert.equal(by(initial.achievements, 'ach_terror_dos_duelos').currentProgress, 5)
  assert.equal((await POST(req('ach_terror_dos_duelos'))).status, 409)
  const [a,b] = await Promise.all([POST(req('ach_gladiador_iberico')), POST(req('ach_gladiador_iberico'))])
  assert.equal(a.status, 200); assert.equal(b.status, 200)
  const results = await Promise.all([a.json(), b.json()])
  assert.equal(results.filter(x => x.alreadyClaimed).length, 1)
  assert.equal(data.get('users/alice').coins, 4800)
  assert.equal(data.get('users/alice').inventory.utilities.fiftyFifty, 2)
  assert.equal(data.get('users/alice').inventory.utilities.freezeTime, 2)
  assert.equal(data.get('achievementProgress/alice').claims.ach_gladiador_iberico, true)
  assert.equal(data.get('users/alice').claimedAchievements.ach_gladiador_iberico, true)
  assert.equal(by((await (await GET(req())).json()).achievements, 'ach_gladiador_iberico').canClaim, false)
  console.log('PASS: real duel history, duplicate records, NPCs, losses, draws, legacy claims, category recovery, title inventory, authentication, rejected early claim, concurrent/repeated claim, exact paid coins and consumables')
})().catch(err => { console.error(err); process.exitCode = 1 })
