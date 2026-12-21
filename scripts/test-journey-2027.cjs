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
const blank = j.readJourney()
const final = j.journeyReward(j.JOURNEY_MAX)
assert.equal(final.id,'journey_1000')
assert.equal(final.item,'arena_journey_1000')
assert.equal(final.coins,25000)
assert.equal(j.JOURNEY_MILESTONES.at(-1),2027)
assert(!j.JOURNEY_MILESTONES.includes(1000))
for (const xp of [3000000,j.JOURNEY_MAX_XP-1]) {
  assert(!j.eligibleRewards(blank,xp).some(r=>r.id===final.id))
}
assert.deepEqual(j.eligibleRewards(blank,j.JOURNEY_MAX_XP).filter(r=>r.id===final.id),[final])
assert(!j.eligibleRewards(j.readJourney({claimed:['journey_1000']}),j.JOURNEY_MAX_XP).some(r=>r.id===final.id))
console.log('PASS: 2027 thresholds, final prize locks until 2027, prior claims remain valid and cannot be duplicated.')

// Exercise the actual claim endpoint with a synthetic player and in-memory transaction.
const tsSource = file => ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
let savedPlayer, savedJourney, writeCount
const collection = name => ({doc: uid => ({path:name+'/'+uid,collection:child=>collection(name+'/'+uid+'/'+child)})})
const db = {
  collection,
  async runTransaction(work) {
    return work({
      get: async ref => ({exists:true,data:()=>ref.path.startsWith('users/')?savedPlayer:savedJourney}),
      set(ref,value) {
        writeCount++
        if(ref.path==='journeys/qa') savedJourney=structuredClone(value)
      },
      update(ref,value) {
        writeCount++
        assert.equal(ref.path,'users/qa')
        Object.assign(savedPlayer,value)
      },
    })
  },
}
const mocks = {
  'next/server': {NextResponse:{json:(body,{status})=>Response.json(body,{status})}},
  'firebase-admin/firestore': {FieldValue:{serverTimestamp:()=>0,arrayUnion:item=>[item]}},
  '@/lib/exclusive-session': {verifyPlayerSession:async()=>({uid:'qa'})},
  '@/lib/firebase-admin': {getAdminFirestore:()=>db},
  '@/lib/economy-helpers': {extractUserCoins:data=>data.coins,extractUserXp:data=>data.xp,getCanonicalBalancePayload:coins=>({coins})},
  '@/lib/journey-server': {journeyRef:(_db,uid)=>collection('journeys').doc(uid)},
  '@/lib/journey': j,
  '@/lib/luna': {},
  '@/lib/progression': {},
  '@/lib/economy': {},
}
const api={exports:{}}
new Function('require','exports','module',tsSource('app/api/journey/route.ts'))(name=>{
  assert.ok(name in mocks,name)
  return mocks[name]
},api.exports,api)
const claim = () => api.exports.POST(new Request('https://example.test/api/journey',{
  method:'POST',headers:{Authorization:'Bearer synthetic'},body:JSON.stringify({claimId:final.id}),
}))
;(async()=>{
  savedPlayer={xp:j.JOURNEY_MAX_XP-1,coins:40}
  savedJourney={claimed:[],correctIds:{}}
  writeCount=0
  assert.equal((await claim()).status,409)
  assert.equal(writeCount,0)
  savedPlayer.xp=j.JOURNEY_MAX_XP
  assert.equal((await (await claim()).json()).claimedNow,true)
  assert.equal(savedPlayer.coins,25040)
  assert.deepEqual(savedPlayer.unlockedArenas,[final.item])
  writeCount=0
  assert.equal((await (await claim()).json()).claimedNow,false)
  assert.equal(writeCount,0)
  savedPlayer={xp:j.JOURNEY_MAX_XP,coins:500,unlockedArenas:[final.item]}
  savedJourney={claimed:['journey_1000'],correctIds:{}}
  assert.equal((await (await claim()).json()).claimedNow,false)
  assert.equal(writeCount,0)
  assert.equal(savedPlayer.coins,500)
  assert.deepEqual(savedPlayer.unlockedArenas,[final.item])
  console.log('PASS: claim endpoint rejects early claims and pays once; legacy winners keep their arena.')
})().catch(err=>{console.error(err);process.exitCode=1})
