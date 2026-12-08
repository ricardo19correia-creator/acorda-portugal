const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const postcss = require('postcss')

function load(path, imports = {}, expose = []) {
  let source = fs.readFileSync(path, 'utf8')
  for (const name of expose) source = source.replace('function ' + name + '(', 'export function ' + name + '(')
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } })
  const m = { exports: {} }
  new Function('require', 'module', 'exports', outputText)(id => id in imports ? imports[id] : require(id), m, m.exports)
  return m.exports
}
const empty = () => null
const { Podium, Rows, PersonalCard, ChampionshipTrophy } = load('app/rankings/page.tsx', {
  '@/lib/format-position': load('lib/format-position.ts'),
  '@/lib/rankings': {},
  '@/components/auth-provider': { useAuth: empty },
  '@/components/site-header': { SiteHeader: empty },
  '@/components/ui/UserAvatar': { UserAvatar: ({ name }) => React.createElement('span', { 'aria-label': name }) },
  '@/components/PlayerProfileModal': empty,
  './TerritoryConquest': empty,
  './RankingShare': empty,
  './arena-data': load('app/rankings/arena-data.ts'),
  './ranking-arena.module.css': { __esModule: true, default: new Proxy({}, { get: (_, p) => p }) },
}, ['Podium','Rows','PersonalCard','ChampionshipTrophy'])
const markup = (Component, props) => renderToStaticMarkup(React.createElement(Component, props))
const players = [
  { uid:'a', displayName:'Campeão de teste', district:'Vila Real', xp:271166, wins1v1:27, level:12, pos:1, rating:1200 },
  { uid:'b', displayName:'Nome português muito comprido para testar o pódio', district:'Porto', xp:27080, wins1v1:12, level:7, pos:2, rating:1100 },
  { uid:'c', displayName:'Terceira de teste', district:'Lisboa', xp:13389, wins1v1:3, level:4, pos:3, rating:1000 },
]
const national = markup(Podium, { players, mode:'nacional', uid:'a' })
assert.deepEqual([...national.matchAll(/data-rank="(\d)"/g)].map(m=>m[1]), ['2','1','3'])
assert.match(national, /champion/)
assert.equal((national.match(/class="podiumYou"/g)||[]).length, 1)
assert.match(national, /271[\s\u00a0\u202f]166/)
assert.match(national, /Nome português muito comprido/)
const guest = markup(Podium, { players:players.slice(0,1), mode:'nacional' })
assert.equal((guest.match(/Lugar livre/g)||[]).length,2)
assert.doesNotMatch(guest, /class="podiumYou"/)
assert.doesNotMatch(markup(Podium,{players,mode:'duelos'}), /271[\s\u00a0\u202f]166/)
assert.match(markup(Podium,{players,mode:'duelos'}), /Vitórias/)
const base = { distance:null, mode:'nacional', signedIn:false, authResolved:false, partial:false }
assert.match(markup(PersonalCard,base),/A sincronizar a tua conta/)
assert.match(markup(PersonalCard,{...base,authResolved:true}),/Entra para ver a tua classificação/)
assert.match(markup(PersonalCard,{...base,authResolved:true,signedIn:true}),/Ainda sem posição/)
assert.match(markup(PersonalCard,{...base,authResolved:true,signedIn:true,own:players[0],personal:players[0],ownRegional:players[0],ownDuel:{...players[0],pos:34}}),/Lideras esta classificação!/)
assert.match(markup(PersonalCard,{...base,authResolved:true,signedIn:true,own:players[0],personal:players[0],partial:true}),/Lideras esta classificação parcial!/)
assert.match(markup(Rows,{players:players.slice(1),mode:'nacional',uid:'b'}),/currentRow/)
const rankingSource = fs.readFileSync('app/rankings/page.tsx', 'utf8')
assert.doesNotMatch(rankingSource, /SeasonPanel|ACTIVE_SEASON_01|id: 'temporada'/)
assert.deepEqual([...rankingSource.matchAll(/\{ id: '(nacional|distrito|duelos)', label:/g)].map(m=>m[1]), ['nacional','distrito','duelos'])
assert.match(markup(ChampionshipTrophy,{}),/trophy-elite.svg/)
const stylesheet = fs.readFileSync('app/rankings/ranking-arena.module.css','utf8')
postcss.parse(stylesheet)
assert.match(stylesheet, /max-width:340px/)
assert.match(stylesheet, /prefers-reduced-motion:reduce/)
for (const path of ['/images/ranking/trophy-elite.svg','/images/lobby-armilar-landscape.webp','/images/match-throne-bg.jpg']) assert.ok(fs.existsSync('public'+path),path)
console.log('PASS: podium order and score units, guest/vacant places, long names, authenticated/guest/loading/unranked states, partial board disclosure, retired season removed, SVG, responsive stylesheet and assets')
