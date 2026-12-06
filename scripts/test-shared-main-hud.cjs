// Run after npm run build. Audit the actual prerendered markup for all five roots.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const files = ['index', 'jogar', 'rankings', 'eventos', 'loja']
let reference
for (const file of files) {
  const html = fs.readFileSync(path.join(root, '.next/server/app', file + '.html'), 'utf8')
  const headers = [...html.matchAll(/<header\b[^>]*data-main-hud="true"[^>]*>[\s\S]*?<\/header>/g)].map(m => m[0])
  assert.equal(headers.length, 1, file + ': exactly one main HUD')
  const header = headers[0]
  assert.match(header, />ACORDA<\/span><strong>PORTUGAL<\/strong>/)
  assert.match(header, />ONLINE<\/span>/)
  assert.match(header, /aria-label="Abrir menu"/)
  assert.doesNotMatch(header, /aria-label="Voltar"|__secondary\b/)
  const menuId = header.match(/<dialog id="([^"]+)" data-ap-player-menu="true" aria-labelledby="([^"]+)"/)
  assert.ok(menuId, file + ': menu dialog exists')
  assert.ok(header.includes('aria-controls="' + menuId[1] + '"'))
  assert.ok(header.includes('id="' + menuId[2] + '"'))
  // Active highlighting and React useId values vary with the route tree.
  const comparable = header.replace(/ aria-current="page"/g, '').replace(/ SiteHeader-module__\w+__desktopActive/g, '').replaceAll(menuId[1], 'menu-id')
  if (reference) assert.equal(comparable, reference, file + ': identical HUD markup')
  else reference = comparable
}
const source = fs.readFileSync(path.join(root, 'app/jogar/page.tsx'), 'utf8')
const matchBranch = source.slice(source.indexOf('// 1. PARTIDA ATIVA:'), source.indexOf('// 2. CENTRAL DE JOGO'))
assert.doesNotMatch(matchBranch, /<SiteHeader/)
const css = fs.readFileSync(path.join(root, 'components/SiteHeader.module.css'), 'utf8')
assert.ok(css.includes(':global(html.ap-arena-match) .mainHeader { display: none; }'))
console.log('PASS: identical home, play, ranking, events and shop HUDs; one header per page; full-screen match preserved.')
