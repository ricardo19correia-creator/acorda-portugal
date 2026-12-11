import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { ARENA_SHOP_CATALOG } from '../src/data/shopArenas'

const results: { name: string; ok: boolean }[] = []
function check(name: string, ok: boolean, detail = '') {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`)
}
function run(name: string, script: string) {
  // Script names are fixed below; never build a command from external input.
  const result = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['run', script], { stdio: 'inherit', shell: process.platform === 'win32' })
  check(name, result.status === 0 && !result.error, result.error?.message || '')
}
function main() {
  console.log('ACORDA PORTUGAL — VERIFIED RELEASE AUDIT')
  run('TypeScript', 'typecheck')
  run('ESLint', 'lint')
  run('Question inventory and integrity', 'audit:questions')
  run('Feedback suite', 'test:feedback')
  run('Production build and bundled regression tests', 'build')

  const arenasDir = path.resolve('public', 'arenas')
  const files = fs.existsSync(arenasDir)
    ? fs.readdirSync(arenasDir).filter(f => /\.(jpg|jpeg|png|webp)$/i.test(f)) : []
  const hashes = files.map(f => crypto.createHash('sha256').update(fs.readFileSync(path.join(arenasDir, f))).digest('hex'))
  check('Arena assets present', files.length > 0, String(files.length))
  check('No byte-identical arena assets', files.length === new Set(hashes).size)
  const ids = new Set<string>()
  const bad = ARENA_SHOP_CATALOG.filter(a => {
    const duplicate = ids.has(a.id)
    ids.add(a.id)
    const image = (a.image || '').replace(/^\//, '')
    return duplicate || !a.id || !a.name || !a.category || !image || !fs.existsSync(path.join('public', image))
  })
  check('Arena catalog integrity', ARENA_SHOP_CATALOG.length > 0 && bad.length === 0, bad.map(a => a.id).join(', '))
  for (const [label, file] of [
    ['APK', 'android/app/build/outputs/apk/release/app-release.apk'],
    ['AAB', 'android/app/build/outputs/bundle/release/app-release.aab'],
  ]) {
    const exists = fs.existsSync(file) && fs.statSync(file).size > 0
    check(label + ' local artifact exists (not signature verification)', exists)
  }
  const pending = [
    'Google and email login, recovery, account deletion, exclusive sessions',
    'XP, wallet, inventory, missions, achievements, vault and purchase verification',
    'Classic, Maluco, district, events and real two-device multiplayer',
    'Android microphone, calls, audio, interruptions, connectivity and recovery',
    'Firebase deployed rules and adversarial permission tests',
    'Android signing, installation, upgrades, Play Billing and Play Console pre-launch report',
    'Manual UI, accessibility and performance testing on supported devices',
  ]
  console.log('\nNOT VERIFIED BY THIS SCRIPT:')
  pending.forEach(item => console.log('PENDING ' + item))
  const failures = results.filter(r => !r.ok)
  console.log('\nAUTOMATED STATUS: ' + (failures.length ? 'FAIL (' + failures.length + ')' : 'PASS'))
  console.log('PLAY STORE READINESS: NOT CERTIFIED — independent device and policy checks required')
  if (failures.length) process.exitCode = 1
}
try { main() } catch (error) { console.error(error); process.exitCode = 1 }
