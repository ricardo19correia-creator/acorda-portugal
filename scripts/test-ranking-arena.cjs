const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const Module = require('node:module')
const source = fs.readFileSync('app/rankings/arena-data.ts', 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
const m = new Module('arena-data'); m._compile(compiled, 'arena-data.js')
const {rankPlayers, searchPlayers, score, amount} = m.exports
const players = [
  {uid:'a',displayName:'Ana Santos',district:'Vila Real',xp:9800,accuracyRate:90,wins1v1:2,losses1v1:0,draws1v1:0,rating:1000},
  {uid:'b',displayName:'João Costa',district:'Açores',xp:9800,accuracyRate:95,wins1v1:1,losses1v1:0,draws1v1:0,rating:1300},
  {uid:'c',displayName:'Maria Silva',district:'Vila Real',xp:1200,accuracyRate:80,wins1v1:10,losses1v1:0,draws1v1:0,rating:1500},
  {uid:'d',displayName:'Diogo Martins',district:'Vila Real',xp:9800,accuracyRate:90,wins1v1:2,losses1v1:0,draws1v1:0,rating:1000},
]
const national=rankPlayers(players,'nacional')
assert.deepEqual(national.map(p=>p.uid),['b','a','d','c'])
assert.deepEqual(national.map(p=>p.pos),[1,2,3,4])
assert.deepEqual(rankPlayers(players,'duelos').map(p=>p.uid),['c','a','d','b'])
assert.deepEqual(rankPlayers([{...players[0],wins1v1:0,duelsPlayed:0}],'duelos'),[])
assert.deepEqual(rankPlayers(players,'distrito','Vila Real').map(p=>p.uid),['a','d','c'])
assert.equal(rankPlayers(players,'distrito','Acores')[0].uid,'b')
assert.equal(searchPlayers(national,'Joao')[0].pos,1)
assert.equal(searchPlayers(national,'Maria')[0].pos,4)
assert.equal(searchPlayers(national,'vila real').length,3)
assert.equal(searchPlayers(national,'xyz').length,0)
assert.equal(score(players[2],'duelos'),10)
assert.equal(score(players[2],'nacional'),1200)
assert.equal(amount(NaN),'0')
assert.ok(players.every(p=>!('pos' in p)))
console.log('PASS: national, regional, duels, ties, stable positions, accent-insensitive search, no mutations')
