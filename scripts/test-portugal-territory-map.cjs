const assert = require('node:assert/strict')
const fs = require('node:fs')
const geo = require('../app/rankings/portugal-territories.json')
const expected=['Aveiro','Beja','Braga','Bragança','Castelo Branco','Coimbra','Évora','Faro','Guarda','Leiria','Lisboa','Portalegre','Porto','Santarém','Setúbal','Viana do Castelo','Vila Real','Viseu']
assert.deepEqual(geo.mainland.map(x=>x.name).sort(),expected.sort())
assert.equal(geo.azores.length,9)
assert.equal(geo.madeira.length,2)
assert.ok(geo.azores.some(x=>x.name.includes('Corvo')))
assert.ok(geo.azores.some(x=>x.name.includes('Santa Maria')))
assert.ok(geo.madeira.some(x=>x.name.includes('Selvagens')))
for (const x of [...geo.mainland,...geo.azores,...geo.madeira]) {
  assert.ok(/^M[\d. -]+(?:L[\d. -]+)+Z(?:M[\d. -]+(?:L[\d. -]+)+Z)*$/.test(x.d),x.name)
  const nums=x.d.match(/-?\d+(?:\.\d+)?/g).map(Number)
  assert.ok(nums.every((n,i)=>n>=0&&n<=(i%2===0?460:510)),x.name)
}
assert.ok(geo.mainland.reduce((s,x)=>s+x.d.length,0)>50000)
assert.ok(fs.statSync(require.resolve('../app/rankings/portugal-territories.json')).size<200000)
assert.ok(geo.source.includes('CAOP 2025')&&geo.source.includes('CC BY 4.0'))
console.log('PASS: 18 districts, all nine Azorean islands, Madeira/Porto Santo/Desertas/Selvagens and valid optimized paths')
