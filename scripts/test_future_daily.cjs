const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const root=path.resolve(__dirname,'..'), loaded=new Map()
function load(filename){
 if(loaded.has(filename))return loaded.get(filename)
 const mod={exports:{}}
 loaded.set(filename,mod.exports)
 const code=ts.transpileModule(fs.readFileSync(path.join(root,filename),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 new Function('module','exports','require',code)(mod,mod.exports,id=>id.startsWith('.')?load(path.join(path.dirname(filename),id+'.ts')):require(id))
 return mod.exports
}
const {FUTURE_TOPICS,lisbonDate,browseableDay,futureArchiveStart,parseOfficialEdition,publicForecast}=load('lib/future-daily-edition.ts')
const {futureWeekStart,buildWeeklyForecastRanking,readWeeklyProjection}=load('lib/future-week.ts')
const opensAt=Date.parse('2026-12-29T00:00:00Z'),day=lisbonDate(opensAt),closesAt=opensAt+3600_000
const fixture={id:day,opensAt,status:'open',editorialStatus:'approved',questions:FUTURE_TOPICS.flatMap(([category],c)=>Array.from({length:10},(_,i)=>({
 id:'q-'+c+'-'+i,title:'Fixture '+c+' '+i,category,options:['Sim','Não'],criteria:'never forwarded',
 criterion:'Consulta a fonte após o fecho',source:'https://example.test/a',closesAt,resolveBy:closesAt+3600_000,
 aiBaseline:{choice:0,rationale:'PRIVATE_REASON'},
 ...(category==='desafio-visual'?{visual:{kind:'image',url:'https://example.test/artwork',source:'https://example.test/credits',rights:'Só para teste',accessibleClue:'Descrição equivalente'}}:{})
})))}
const q=fixture.questions[0];q.outcome={type:'official',choice:1,evidence:'https://example.test/result',recordedAt:closesAt+1000,operatorAccount:'PRIVATE_OPERATOR'}
const edition=parseOfficialEdition(fixture,day);assert.ok(edition)
assert.equal(edition.questions.length,140)
assert.equal(parseOfficialEdition({...fixture,editorialStatus:'draft'},day),null)
assert.equal(parseOfficialEdition({...fixture,questions:fixture.questions.slice(1)},day),null)
const wrong=structuredClone(fixture);wrong.questions[1].category='geografia'
assert.equal(parseOfficialEdition(wrong,day),null)
const invalidMedia=structuredClone(fixture);invalidMedia.questions.at(-1).visual.url='javascript:alert(0)'
assert.equal(parseOfficialEdition(invalidMedia,day),null)
assert.equal(publicForecast(q,closesAt-1).aiChoice,undefined)
assert.equal(publicForecast(q,closesAt-1).result,undefined)
assert.equal(publicForecast(q,closesAt+1000,1).result.choice,1)
assert.ok(!JSON.stringify(publicForecast(q,closesAt+1000)).includes('PRIVATE_'))
assert.equal(publicForecast(fixture.questions[1],fixture.questions[1].resolveBy).status,'cancelled')
assert.equal(browseableDay('2026-12-30',day),false)
assert.equal(browseableDay('2026-12-03',day),true)
assert.equal(browseableDay('2026-02-31',day),false)
assert.equal(browseableDay(futureArchiveStart(day),day),true)
assert.equal(browseableDay('2026-05-01',day),false)
assert.equal(browseableDay(day,'2027-05-17'),true)
const long=structuredClone(fixture)
long.questions[1].resolveBy=Date.parse('2027-05-16T23:59:00Z')
assert.ok(parseOfficialEdition(long,day))
long.questions[1].resolveBy=Date.parse('2027-07-01T00:00:00Z')
assert.equal(parseOfficialEdition(long,day),null)
assert.equal(futureWeekStart(day),'2026-12-28')
const users=[{uid:'a',displayName:'Ana'},{uid:'b',displayName:'Bia'},{uid:'c',displayName:'Clara'}]
const entries=[{uid:'a',day,choices:{[q.id]:1}},{uid:'b',day,choices:{[q.id]:0}},{uid:'c',day,choices:{[q.id]:1}}]
assert.deepEqual(buildWeeklyForecastRanking('2026-12-28',[edition],users,entries,closesAt-1),[])
assert.deepEqual(buildWeeklyForecastRanking('2026-12-28',[edition],users,[...entries,entries[0]],closesAt+1000),[
 {rank:1,displayName:'Ana',points:1},{rank:1,displayName:'Clara',points:1}
])
assert.deepEqual(readWeeklyProjection({rows:[{rank:1,displayName:'Ana',points:1,uid:'private'}]}),[{rank:1,displayName:'Ana',points:1}])
console.log('PASS: approved editions only, 140 balanced forecasts, media and source checks, pre-cutoff privacy, archive bounds and weekly ranking.')
