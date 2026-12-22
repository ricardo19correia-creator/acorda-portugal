const assert = require('node:assert/strict')
const fs = require('node:fs'),path=require('node:path'),ts=require('typescript')
const root=path.join(__dirname,'..')
const read=p=>fs.readFileSync(path.join(root,p),'utf8')
function load(p){
 const m={exports:{}}
 const code=ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 new Function('require','exports','module',code)(id=>{
  if(id==='next/server')return require(id)
  if(id.startsWith('@/'))return new Proxy({}, {get(){return ()=>{throw Error('Retired action must not read or write player data')}}})
  return require(id)
 },m.exports,m)
 return m.exports
}
;(async()=>{
 const catalog=read('components/jogar/CategoryCatalog.tsx')
 assert(!catalog.includes('FUTURE_CATEGORY'))
 const events=read('app/eventos/page.tsx'), teaser=read('components/events/futuro-teaser.tsx')
 assert(events.includes('<FuturoTeaser />'))
 assert(teaser.includes('Brevemente')&&teaser.includes('Em construção')&&teaser.includes('acontecimentos reais'))
 assert(!teaser.includes('<Link')&&!teaser.includes('<button')&&!teaser.includes('useAuth'))
 for(const p of ['app/jogar/futuro/page.tsx','app/eventos/futuro/page.tsx'])assert(read(p).includes("redirect('/eventos#desafia-o-futuro')"))
 for(const p of ['app/api/futuro/route.ts','app/api/futuro/jogo/route.ts']){
  const route=load(p)
  process.env.FUTURE_DAILY_ENABLED='1'
  const response=await route.GET()
  assert.equal(response.status,200)
  assert.deepEqual(await response.json(),{state:'coming_soon'})
  assert.equal((await route.POST()).status,409)
 }
 assert(!read('app/rankings/page.tsx').includes('/competicao?'))
 assert(read('app/competicao/page.tsx').includes("redirect('/ranking')"))
 assert(read('app/jogar/competitivo/page.tsx').includes("redirect('/jogar/duelo')"))
 assert(!read('components/PlayerProfileModal.tsx').includes('/jogar/competitivo'))
 const c=load('app/api/competition/route.ts')
 assert.equal((await c.GET()).status,410)
 for(const [mode,action] of [['board','view'],['queue','search'],['queue','create'],['queue','join'],['daily','start'],['clubs','create'],['clubs','join'],['friends','add']]){
  const r=await c.POST(new Request('https://acordaportugal.pt/api/competition',{method:'POST',body:JSON.stringify({mode,action})}))
  assert.equal(r.status,410,mode+'/'+action)
 }
 console.log('PASS: upcoming-only Future, no category or active API; retired competition routes and starts; normal rankings and duels remain.')
})().catch(err=>{console.error(err);process.exitCode=1})
