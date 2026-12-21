const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const exports_ = {}
new Function('exports', ts.transpileModule(fs.readFileSync('lib/username-policy.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText)(exports_)
const { parseUsername, planUsernameWrite, USERNAME_RENAME_COST } = exports_
assert.equal(USERNAME_RENAME_COST, 1000)
assert.equal(parseUsername('  Ríky  Moreira ').key, parseUsername('RIKY MOREIRA').key)
assert.equal(parseUsername('Ｒｉｋｙ').key, 'riky')
assert.throws(() => parseUsername('Riky\u200b'), e => e.reason === 'invalid')
assert.throws(() => parseUsername('abc@example.pt'), e => e.reason === 'invalid')
const first = { uid: 'uid-1', proposed: 'Riky', hasPriorName: false, balance: 50 }
assert.equal(planUsernameWrite(first).charge, 0)
assert.throws(() => planUsernameWrite({ ...first, reservedBy: 'uid-2' }), e => e.reason === 'taken')
const change = { ...first, hasPriorName: true, currentName: 'Outro', confirmCost: 1000, balance: 1250 }
assert.equal(planUsernameWrite(change).balance, 250)
assert.throws(() => planUsernameWrite({ ...change, balance: 999 }), e => e.reason === 'balance')
assert.throws(() => planUsernameWrite({ ...change, confirmCost: 0 }), e => e.reason === 'confirm')
assert.throws(() => planUsernameWrite({ ...change, reservedBy: 'uid-2' }), e => e.reason === 'taken')
assert.equal(planUsernameWrite({ ...change, currentName: 'Riky' }).charge, 0)
console.log('Passou: primeiro nome grátis, normalização, conflitos, saldo e confirmação do débito.')
