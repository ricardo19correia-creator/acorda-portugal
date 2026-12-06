// Regression tests against deterministic fixtures and a serialized Firestore mock.
// No production accounts, credits or data are touched.
const assert=require('node:assert/strict')
const Module=require('node:module')
const fs=require('node:fs'),path=require('node:path')
const ts=require('typescript')
const root=path.resolve(__dirname,'..')
const load=Module._load
let mockAdmin
Module._load=function(name,parent,main){
  if(name==='@/lib/firebase-admin')return mockAdmin
  if(name==='@/lib/exclusive-session')return {verifyPlayerSession:async (req, token) => mockAdmin.getAdminAuth().verifyIdToken(token || req.headers.get('authorization')?.replace(/^Bearer /i,''))}
  if(name.startsWith('@/'))name=path.join(root,name.slice(2))
  return load.call(this,name,parent,main)
}
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f)
const core=require('../lib/daily-missions-core.ts')
const { Timestamp }=require('firebase-admin/firestore')
assert.equal(core.OFFICIAL_DAILY_MISSIONS.length,28)
const seen=new Set()
let previous=[]
for(let day=1;day<=28;day++){
  const date=`2026-12-${String(day).padStart(2,'0')}`
  const selected=core.selectDailyMissions('player-1',date)
  assert.equal(selected.length,3)
  assert.equal(new Set(selected.map(m=>m.type)).size,3)
  assert.deepEqual(selected,core.selectDailyMissions('player-1',date))
  assert.ok(selected.every(m=>!previous.includes(m.type)),date)
  previous=selected.map(m=>m.type)
  selected.forEach(m=>seen.add(m.id))
}
assert.ok(seen.size>18)
assert.notDeepEqual(core.selectDailyMissions('player-1','2026-12-06'),core.selectDailyMissions('player-2','2026-12-06'))
for(const [date,hours] of [['2026-03-29T12:00:00Z',23],['2026-10-25T12:00:00Z',25],['2026-12-06T12:00:00Z',24]]){
  const day=core.lisbonDay(Date.parse(date))
  assert.equal(day.resetsAt-day.startsAt,hours*3600000)
  assert.equal(core.lisbonDate(day.resetsAt-1),day.date)
  assert.notEqual(core.lisbonDate(day.resetsAt),day.date)
}
assert.equal(core.formatMissionCountdown(60000,0),'0h 01m 00s')
const selected=[{selectedOption:'A'},{selectedOption:'D'},{selectedOption:null},{selectedOption:''}]
assert.equal(core.countSelectedAnswers(selected),2)
const classic=core.missionMatch('1','normal','desafio-nacional',10,7,5)
const maluco=core.missionMatch('2','normal','modo-maluco',10,6,3)
const duel=core.missionMatch('3','1v1',null,4,3,2,false)
const defs=core.OFFICIAL_DAILY_MISSIONS.filter(m=>['daily_questions_25','daily_correct_16','daily_streak_5','daily_matches_3','daily_classic_1','daily_maluco_1','daily_visual_1'].includes(m.id))
const progress=core.missionProgress(defs,[classic,maluco,duel,classic],{})
const get=(list,id)=>list.find(m=>m.id===id)
assert.equal(get(progress,'daily_questions_25').progress,24)
assert.equal(get(progress,'daily_correct_16').progress,16)
assert.equal(get(progress,'daily_streak_5').progress,5)
assert.equal(get(progress,'daily_matches_3').progress,2)
assert.equal(get(progress,'daily_classic_1').progress,1)
assert.equal(get(progress,'daily_maluco_1').progress,1)
assert.equal(get(progress,'daily_visual_1').progress,0)

const day=core.lisbonDay()
const data=new Map([['users/alice',{xp:100,coins:20,displayName:'Alice'}],['users/legacy',{xp:0,coins:50,dailyMissions:{date:day.date,claimed:{daily_questions_10:true}}}]])
const docRef=p=>({path:p,id:p.split('/').at(-1),collection:name=>collection(p+'/'+name)})
const collection=(p,clauses=[])=>({path:p,clauses,doc:id=>docRef(p+'/'+id),where:(...v)=>collection(p,[...clauses,v])})
const snapshot=p=>({id:p.split('/').at(-1),ref:docRef(p),exists:data.has(p),data:()=>data.get(p)})
const comparable=v=>typeof v?.toMillis==='function'?v.toMillis():v
let queue=Promise.resolve()
const db={collection,runTransaction(fn){
  const next=queue.then(async()=>{
    const writes=[]
    const tx={
      get:async ref=>{
        if(!ref.clauses)return snapshot(ref.path)
        const docs=[...data.keys()].filter(p=>p.startsWith(ref.path+'/')&&p.slice(ref.path.length+1).split('/').length===1).map(snapshot).filter(s=>ref.clauses.every(([field,op,value])=>{
          const left=comparable(s.data()[field]),right=comparable(value)
          return op==='=='?left===right:op==='>='?left>=right:op==='<'?left<right:false
        }))
        return {docs,size:docs.length}
      },
      getAll:async(...refs)=>refs.map(r=>snapshot(r.path)),
      set:(ref,value,options)=>writes.push(()=>data.set(ref.path,options?.merge?{...data.get(ref.path),...value}:value)),
      update:(ref,value)=>writes.push(()=>data.set(ref.path,{...data.get(ref.path),...value})),
    }
    const result=await fn(tx);writes.forEach(w=>w());return result
  });queue=next.catch(()=>{});return next
}}
mockAdmin={getAdminAuth:()=>({verifyIdToken:async token=>['alice','legacy'].includes(token)?{uid:token,firebase:{sign_in_provider:'password'}}:null}),getAdminFirestore:()=>db}
const {GET,POST}=require('../app/api/daily-missions/route.ts')
const req=(token='alice',body)=>new Request('http://localhost/api/daily-missions',{method:body?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})})
const read=async r=>({status:r.status,...await r.json()})
;(async()=>{
  const guest=await read(await GET(req('')))
  assert.equal(guest.guest,true);assert.equal(guest.missions.length,3)
  assert.equal((await GET(req('invalid'))).status,401)
  const initial=await read(await GET(req()))
  assert.equal(initial.status,200);assert.equal(initial.missions.length,3)
  const chosen=initial.missions[0]
  assert.equal((await POST(req('alice',{date:day.date,missionId:chosen.id}))).status,409)
  assert.equal((await POST(req('alice',{date:'2020-01-01',missionId:chosen.id}))).status,409)
  const unassigned=core.OFFICIAL_DAILY_MISSIONS.find(m=>!initial.missions.some(d=>d.id===m.id))
  assert.equal((await POST(req('alice',{date:day.date,missionId:unassigned.id}))).status,409)
  // Genuine persisted server receipts across modes, and an older valid fallback.
  for(const mode of ['desafio-nacional','modo-maluco','desafio-visual']){
    for(let i=0;i<4;i++){
      const m=core.missionMatch(mode+i,'normal',mode,10,10,10)
      data.set('dailyMissionProgress/alice/receipts/'+m.id,{...m,date:day.date,uid:'alice'})
    }
  }
  const time=Timestamp.fromMillis(day.startsAt+1)
  data.set('users/alice/match_rewards/fallback',{matchId:'fallback',userId:'alice',gameType:'normal',categorySlug:'desafio-nacional',totalQuestions:10,correctAnswers:5,questionsAnswered:9,bestStreak:3,processedAt:time})
  data.set('games/fallback',{userId:'alice',totalQuestions:10,correctAnswers:5,processed:true})
  data.set('users/alice/match_rewards/fake',{matchId:'fake',userId:'alice',gameType:'normal',totalQuestions:10,correctAnswers:10,processedAt:time})
  const updated=await read(await GET(req()))
  assert.equal(updated.status,200)
  assert.deepEqual(updated.missions.map(m=>m.id),initial.missions.map(m=>m.id))
  assert.ok(updated.missions.every(m=>m.isComplete))
  assert.equal(data.get('dailyMissionProgress/alice/receipts/fallback').answered,9)
  assert.equal(data.has('dailyMissionProgress/alice/receipts/fake'),false)
  const body={date:day.date,missionId:chosen.id,coinsEarned:99999,uid:'legacy'}
  const results=await Promise.all([POST(req('alice',body)),POST(req('alice',body))]).then(rs=>Promise.all(rs.map(read)))
  assert.ok(results.every(r=>r.status===200))
  assert.equal(results.filter(r=>r.alreadyClaimed).length,1)
  assert.equal(data.get('users/alice').xp,100+chosen.xpReward)
  assert.equal(data.get('users/alice').coins,20+chosen.coinsReward)
  assert.equal(data.get('publicProfiles/alice').xp,100+chosen.xpReward)
  assert.equal(get((await read(await GET(req()))).missions,chosen.id).isClaimed,true)
  const legacy=await read(await GET(req('legacy')))
  assert.deepEqual(legacy.missions.map(m=>m.id),core.LEGACY_MISSION_IDS)
  assert.equal(get(legacy.missions,'daily_questions_10').isClaimed,true)
  const previousClaim=await read(await POST(req('legacy',{date:day.date,missionId:'daily_questions_10'})))
  assert.equal(previousClaim.alreadyClaimed,true);assert.equal(data.get('users/legacy').coins,50)
  console.log('PASS: 28 templates, non-repeating daily selection, per-player boards, Lisbon DST and midnight, real multi-mode progress, fallback recovery, anonymous gating, expired/unassigned/incomplete rejection and concurrent idempotent claims')
})().catch(err=>{console.error(err);process.exitCode=1})
