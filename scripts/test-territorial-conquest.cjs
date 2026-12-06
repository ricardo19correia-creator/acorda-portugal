const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const Module = require('node:module')
const path = require('node:path')
function load(name){
  const filename=path.resolve('app/rankings',name+'.ts')
  const m=new Module(filename,module); m.filename=filename
  m.require=(id)=>id==='./arena-data'?load('arena-data'):require(id)
  m._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename)
  return m.exports
}
const {territorialObjective,playerContribution,compareTerritories}=load('territorial-data')
const a=[{name:'Vila Real',pos:1,totalXp:1000},{name:'Porto',pos:2,totalXp:500},{name:'Açores',pos:0,totalXp:0}]
assert.deepEqual(territorialObjective(a,'Vila Real'),{kind:'lead',rival:'Porto',gap:500,progress:100})
assert.equal(territorialObjective(a,'Porto').gap,501)
assert.equal(territorialObjective(a,'Açores').gap,501)
assert.equal(territorialObjective([{name:'Madeira',pos:0,totalXp:0}],'Madeira').gap,1)
assert.equal(territorialObjective([{name:'Madeira',pos:1,totalXp:10}],'Madeira').rival,null)
assert.equal(territorialObjective([{name:'Porto',pos:1,totalXp:500},{name:'Lisboa',pos:2,totalXp:500}],'Lisboa').gap,1)
assert.deepEqual(playerContribution({district:'Vila Real',xp:200},a[0]),{xp:200,percent:20})
assert.deepEqual(playerContribution({district:'Acores',xp:0},a[2]),{xp:0,percent:0})
assert.equal(playerContribution({district:'Porto',xp:200},a[0]),null)
const b=[{name:'Vila Real',pos:2,totalXp:1000},{name:'Porto',pos:1,totalXp:1100},{name:'Açores',pos:0,totalXp:0}]
assert.deepEqual(compareTerritories(b,a),{'Vila Real':{xp:0,from:1,to:2},Porto:{xp:600,from:2,to:1}})
assert.deepEqual(compareTerritories(a,a),{})
const geo=require('../app/rankings/portugal-territories.json')
const rings=geo.madeira[0].d.match(/M[^Z]+Z/g)
assert.ok(rings.some(r=>Number(r.match(/^M([\d.]+)/)[1])<110))
assert.ok(rings.some(r=>Number(r.match(/^M([\d.]+)/)[1])>=120))
assert.ok(rings.some(r=>{const x=Number(r.match(/^M([\d.]+)/)[1]);return x>=110&&x<120}))
assert.ok(fs.statSync('public/images/ranking/territorial-atlas-v2.webp').size<300000)
console.log('PASS: real contributions, territorial goals, ties, empty rankings, snapshot changes, island geometry, texture budget')
