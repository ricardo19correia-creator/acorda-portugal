const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const {outputText}=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../lib/journey.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
const m={exports:{}}
new Function('module','exports',outputText)(m,m.exports)
const j=m.exports
assert.equal(j.JOURNEY_MAX,2027)
for(let l=1;l<=1000;l++){const n=l-1;assert.equal(j.journeyThreshold(l),Math.floor(250*n+(3000000-250*999)*n*n/(999*999)))}
for(let l=2;l<=2027;l++){const x=j.journeyThreshold(l);assert.equal(j.journeyProgress(x-1).level,l-1);assert.equal(j.journeyProgress(x).level,l)}
assert.equal(j.journeyProgress(3000000).percent,0)
assert.equal(j.journeyProgress(j.JOURNEY_MAX_XP).percent,100)
assert.equal(j.journeyProgress(j.JOURNEY_MAX_XP+100000).level,2027)
assert.equal(j.journeyReward(1000).item,'arena_journey_1000')
assert.equal(j.journeyReward(1000).coins,25000)
assert(!j.eligibleRewards({correctIds:{},claimed:['journey_1000']},j.JOURNEY_MAX_XP).some(r=>r.id==='journey_1000'))
console.log('PASS: 2,027 levels, legacy thresholds unchanged, final cap and original one-time prize preserved.')
