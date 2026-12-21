// Render real lobby components against account/mission fixtures, without network or account writes.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const ts=require('typescript'),React=require('react')
const {renderToStaticMarkup}=require('react-dom/server')
const root=path.resolve(__dirname,'..')
const source=fs.readFileSync(path.join(root,'components/jogar/JogarHub.tsx'),'utf8')
const css=fs.readFileSync(path.join(root,'components/jogar/JogarHub.module.css'),'utf8')
const {outputText}=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,esModuleInterop:true}})
const styleMock=new Proxy({},{get:(_,k)=>k==='__esModule'?false:String(k)})
let user=null,profile=null,board=null
const mission=(id, title, progress, isClaimed=false)=>({id,title,description:'Descrição oficial',target:10,progress,isComplete:progress===10,isClaimed,percentage:progress*10,icon:'target',xpReward:100,coinsReward:50})
const state=(missions,options={})=>({missions,countdown:'10h 30m 00s',pending:null,error:'',loading:false,signedIn:!!user,claim:()=>{},refresh:()=>{},date:'2026-12-06',...options})
const mocked={
  'next/link':({href,children,...rest})=>React.createElement('a',{href,...rest},children),
  'next/navigation':{useRouter:()=>({push(){}}),useSearchParams:()=>new URLSearchParams()},
  '@/components/auth-provider':{useAuth:()=>({user,profile,authResolved:true})},
  '@/context/AudioContext':{MusicControl:()=>null},
  '@/lib/progression':{calculateLevelProgress:()=>({currentLevel:{level:11},nextLevel:{level:12},xpRemaining:4878,progressPercentage:93,isMaxLevel:false})},
  '@/components/UserAvatar':{UserAvatar:()=>React.createElement('span',{},'Avatar')},
  '@/components/auth-wall-modal':{AuthWallModal:()=>null},
  '@/lib/utils':{safeRandomUUID:()=> 'test-game'},
  '@/hooks/use-daily-missions':{useDailyMissions:()=>board},
}
const localModules = new Map()
function load(id, from) {
  if(Object.hasOwn(mocked,id)) return mocked[id]
  if(id.endsWith('.module.css'))return styleMock
  if(!id.startsWith('@/')&&!id.startsWith('.'))return require(id)
  const base=id.startsWith('@/')?path.join(root,id.slice(2)):path.resolve(path.dirname(from),id)
  const file=[base,base+'.ts',base+'.tsx',base+'.js',path.join(base,'index.ts'),path.join(base,'index.tsx')].find(f=>fs.existsSync(f)&&fs.statSync(f).isFile())
  if(!file)throw Error('Missing fixture module '+id)
  if(localModules.has(file))return localModules.get(file).exports
  const mod={exports:{}};localModules.set(file,mod)
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
  new Function('require','module','exports',code)(next=>load(next,file),mod,mod.exports)
  return mod.exports
}
const mod={exports:{}}
new Function('require','module','exports',outputText)(id=>load(id,path.join(root,'components/jogar/JogarHub.tsx')),mod,mod.exports)
const render=()=>renderToStaticMarkup(React.createElement(mod.exports.JogarHub))
const fixtures=[mission('one','Responder a 10 perguntas',10),mission('two','Acertar perguntas',5),mission('three','Concluir partida',10,true)]
board=state(fixtures.map(x=>({...x,progress:0,isComplete:false,isClaimed:false,percentage:0})))
let html=render()
const dialog=html.match(/<dialog[\s\S]*?<\/dialog>/)?.[0]
assert.ok(dialog)
const visible=html.replace(dialog,'')
assert.match(visible,/Missões diárias/)
assert.match(visible,/3 desafios por dia/)
const categoryCards=[...visible.matchAll(/data-category="([^"]+)"/g)].map(m=>m[1])
assert.equal(categoryCards.length,20)
assert.equal(categoryCards[19],'desafia-o-futuro')
assert.match(visible,/<a[^>]+href="\/jogar\/futuro"[^>]+data-category="desafia-o-futuro"/)
assert.equal((visible.match(/href="\/jogar\/futuro"/g)||[]).length,1)
assert.doesNotMatch(visible, /Categoria 20/)
assert.match(visible,/src="\/images\/categories\/desafia-o-futuro.svg"/)
assert.ok(fs.existsSync(path.join(root,'public/images/categories/desafia-o-futuro.svg')))
assert.doesNotMatch(visible,/Campeonato oficial/)

assert.doesNotMatch(visible,/Responder a 10 perguntas|Descrição oficial|Renova em/)
for(const name of ['Experimentar sem conta','Multiplayer','Meu distrito','Modo maluco','Desafio visual','História','Futebol'])assert.ok(visible.includes(name),name)
assert.match(dialog,/Iniciar sessão/)
assert.doesNotMatch(dialog,/aria-label="Receber recompensa:/)
assert.match(dialog,/50 Açordas/)
assert.match(css,/\.missionDialog\{[^}]*display:none/)
assert.match(css,/\.missionDialog\[open\]\{display:flex/)
assert.match(source,/dialog\.showModal\(\)/)
assert.match(source,/missionState\.claim\(id\)/)
assert.match(source,/searchParams\?\.get\('tab'\) === 'missoes'/)
user={uid:'test-account',displayName:'Riky'}
profile={xp:12345,streak:4,district:'Vila Real'}
board=state(fixtures)
html=render()
assert.match(html,/data-ready="true"/)
assert.match(html,/1 prémio por receber/)
assert.match(html,/2\/3/)
assert.match(html,/Prestígio 11/)
assert.match(html,/Vila Real/)
assert.match(html,/Pronta a receber/)
assert.match(html,/Recebida/)
assert.equal((html.match(/aria-label="Receber recompensa:/g)||[]).length,1)
board=state(fixtures.map(x=>({...x,progress:10,isComplete:true,isClaimed:true})))
html=render()
assert.match(html,/Tudo concluído/)
assert.match(html,/data-complete="true"/)
board=state(fixtures,{error:'Erro de ligação'})
html=render()
assert.match(html,/Tentar novamente/)
assert.doesNotMatch(html,/1 prémio por receber/)
console.log('PASS: compact mission entry, closed accessible modal, real progress/claim states, guest gating, deep link, all five modes and account navigation.')
