const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript')
const root=path.join(__dirname,'..'),file=path.join(root,'lib/presenter.ts')
const compiled=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText
const m={exports:{}};new Function('exports','module','require',compiled)(m.exports,m,require('node:module').createRequire(file))
const {presenterCast,presenterDelivery,isCallPresenterIdentity,PRESENTER_NAME}=m.exports
const categories=['','portugal','historia','geografia','futebol-portugues','desporto','cultura','gastronomia','humor','modo-maluco','musica','cinema-tv','atualidade','portugal-politico','ciencia-tecnologia','empresas-portuguesas','personalidades','mundo','desafio-visual','guerra-semanal','desafio-cidade','conquista-do-distrito','royale','treino','competitivo']
assert.equal(PRESENTER_NAME,'Dom Afonso Sábio')
for(const category of categories){const c=presenterCast(category,{city:'Vila Real',district:'Vila Real'});assert.equal(c.name,PRESENTER_NAME);assert.equal(c.portrait,'');assert(!isCallPresenterIdentity(c.name));assert.deepEqual(presenterDelivery(c.name),presenterDelivery(PRESENTER_NAME))}
assert.equal(presenterCast('desafio-cidade',{city:'Ponta Delgada'}).studio,'ESTÚDIO · PONTA DELGADA')
const ui=fs.readFileSync(path.join(root,'components/quiz/match-presenter.tsx'),'utf8')
assert(ui.includes('presenterCast(categorySlug,territory)'));assert(!ui.includes('/api/presenter/municipality'));assert(!ui.includes('virtualFallback'));assert(ui.includes('<AfonsoRoyal3D'));assert(!ui.includes('<VascoFaceRig'))
assert.equal(Object.keys(require('../lib/presenter-cast.json')).length,1)
assert(isCallPresenterIdentity('Cristiano Ronaldo'))
console.log('Verified: Dom Afonso Sábio is the exclusive host across categories and territorial challenges; call contacts unchanged.')
