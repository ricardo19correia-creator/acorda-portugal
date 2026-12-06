const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const Module = require('node:module')
const compiled = ts.transpileModule(fs.readFileSync('lib/format-position.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText
const m = new Module('format-position')
m._compile(compiled, 'format-position.js')
const { formatPosition } = m.exports

for (const n of [1, 2, 3, 34, 999, 100000]) {
  assert.equal(formatPosition(n), `${n}.º`)
}
for (const n of [null, undefined, 0, -1, 1.5, NaN, Infinity, '34']) {
  assert.equal(formatPosition(n), '—')
}
console.log('PASS: Portuguese ordinal ranks and unclassified fallback')
