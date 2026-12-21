const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const source = fs.readFileSync('lib/player-name.ts', 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
const exportsObject = {}
new Function('exports', compiled)(exportsObject)
const { getNameChangeCost, normalizePlayerName, validatePlayerName } = exportsObject
assert.deepEqual(Array.from({ length: 5 }, (_, i) => getNameChangeCost(i)), [2500, 5000, 10000, 20000, 40000])
for (const value of [-1, 0.5, '2', NaN, Infinity, 100]) assert.equal(getNameChangeCost(value), Infinity)
assert.equal(getNameChangeCost(undefined), 2500)
assert.equal(normalizePlayerName('  Nome   Público '), 'Nome Público')
assert.throws(() => validatePlayerName('email@example.com'))
assert.throws(() => validatePlayerName(''))
console.log('PASS: escalating nickname prices, safe integer bounds and public name validation')
