const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const ts = require('typescript'), React = require('react')
const {renderToStaticMarkup} = require('react-dom/server')
const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')
function load(file, mocks = {}) {
  const {outputText} = ts.transpileModule(read(file), {compilerOptions: {jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true}}), mod = {exports:{}}
  new Function('require','module','exports',outputText)(id => Object.hasOwn(mocks,id) ? mocks[id] : require(id), mod, mod.exports)
  return mod.exports
}
const trial = load('lib/guest-trial.ts')
const params = url => new URL(url, 'https://acordaportugal.pt').searchParams
const canonical = trial.guestTrialUrl('test-match')
assert(trial.isGuestTrial(params(canonical)))
assert(trial.isGuestTrial(params(trial.GUEST_TRIAL_PATH)))
for(const suffix of ['&eventId=event','&dist=Porto','&arena=paid','&cat=portugal','&type=event','&trial=0','&game=duplicate']) assert(!trial.isGuestTrial(params(canonical+suffix)),suffix)
assert(!trial.isGuestTrial(params('/jogar?gameType=normal&cat=desafio-nacional')))
assert(!trial.isGuestTrial(params('/jogar?gameType=event&cat=desafio-nacional&trial=1')))
let query = params(canonical), user = null
const {QuizPage} = load('components/quiz/page.tsx',{
  'next/navigation':{useSearchParams:()=>query,useRouter:()=>({})},
  '@/components/auth-provider':{useAuth:()=>({user,profile:user?{uid:user.uid}:null,authResolved:true})},
  '@/components/quiz/quiz-screen':{QuizScreen:props=>React.createElement('span',{'data-trial':props.guestTrial,'data-category':props.categorySlug,'data-uid':props.userId??'none'},'motor oficial')},
  '@/components/auth-wall-modal':{AuthWallView:()=>React.createElement('span',{},'conta necessária')},
  '@/lib/utils':{safeRandomUUID:()=> 'generated'},'@/lib/guest-trial':trial
})
const render = () => renderToStaticMarkup(React.createElement(QuizPage,{guestTrial:true}))
assert.match(render(),/data-trial="true".*data-category="desafio-nacional".*data-uid="none"/)
query=params(canonical+'&eventId=test');assert.match(render(),/conta necessária/)
query=params('/jogar?cat=desafio-nacional&gameType=normal');assert.match(render(),/conta necessária/)
user={uid:'real'},query=params(canonical);assert.match(render(),/data-trial="true".*data-uid="none"/)
query=params('/jogar?cat=desafio-nacional&gameType=normal');assert.match(render(),/data-trial="false".*data-uid="real"/)
const screen=read('components/quiz/quiz-screen.tsx')
assert.match(screen,/if \(guestTrial \|\| !user\?\.uid\) \{\s*return/)
assert.match(screen,/if \(guestTrial\) \{ setPhase\('finished'\); return \}/)
assert.match(screen,/useLunaCall\(guestTrial \? undefined : user\?\.uid/)
assert.match(screen,/if \(guestTrial\) \{ router.replace\(guestTrialUrl\(nextGameId\)\); return \}/)
assert.match(read('components/quiz/result-screen.tsx'),/Partida experimental\. XP, Acordas e classificação não são guardados/)
assert(!fs.existsSync(path.join(root,'app/jogar/treino/page.tsx')))
assert(!read('components/jogar/JogarHub.tsx').includes('/jogar/treino'))
console.log('PASS: public trial uses the original quiz, blocks alternate game modes, isolates guests and signed-in trial users, prevents rewards and supports replay.')
