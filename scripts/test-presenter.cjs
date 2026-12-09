const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const ts=require('typescript'),root=path.join(__dirname,'..')
const source=fs.readFileSync(path.join(root,'lib/presenter.ts'),'utf8')
const result=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText
const m={exports:{}};new Function('exports','module','require',result)(m.exports,m,require('node:module').createRequire(path.join(root,'lib/presenter.ts')))
const {presenterLine,presenterIntro,portugueseVoice,PRESENTER_PORTRAIT,PRESENTER_RIG,PRESENTER_WELCOME}=m.exports
assert.equal(presenterLine('question','Qual é a capital?',0),'Qual é a capital?')
assert.notEqual(presenterLine('correct','SECRET ANSWER',0),presenterLine('correct','SECRET ANSWER',1))
assert(!presenterLine('correct','SECRET ANSWER',3).includes('SECRET'))
assert.equal(portugueseVoice([{lang:'pt-BR',name:'Português'}]),undefined)
assert.equal(portugueseVoice([{lang:'pt-PT',name:'João'},{lang:'pt-PT',name:'Maria',localService:true}]).name,'João')
assert(fs.statSync(path.join(root,'public',PRESENTER_PORTRAIT)).size<180000)
assert(fs.statSync(path.join(root,'public/assets/presenter/vasco-speech-v2.webp')).size<180000)
const manifest=require('../lib/presenter-clips.json')
for(const [line,asset] of Object.entries(manifest)){assert(line.length>4);assert(fs.statSync(path.join(root,'public',asset)).size>500)}
assert.equal(Object.keys(manifest).length,50)
assert(manifest[PRESENTER_WELCOME])
for(let r=0;r<20;r++){const intro=presenterIntro(r);if(intro)assert(manifest[intro]);for(const moment of ['locked','correct','wrong','timeout','win','loss','draw','finished'])assert(manifest[presenterLine(moment,'ignored',r)],moment+':'+r)}
const rig=JSON.parse(fs.readFileSync(path.join(root,'public',PRESENTER_RIG),'utf8'));assert(rig.vertexCount>=1000&&rig.indices.length>=5000&&rig.vertices.length===rig.vertexCount*rig.stride);assert(rig.indices.every(i=>i>=0&&i<rig.vertexCount))
for(const file of ['components/quiz/quiz-screen.tsx','components/duel-arena.tsx','app/jogar/competitivo/page.tsx','app/jogar/treino/page.tsx','app/competicao/page.tsx'])assert(fs.readFileSync(path.join(root,file),'utf8').includes('<MatchPresenter'),file)
console.log('Presenter: exact prompt, rotated reactions, pt-PT voices, 50 neural studio clips, five game integrations and 3D face surface verified.')

const {presenterCast}=m.exports
for(const category of ['portugal','historia','geografia','futebol-portugues','desporto','cultura','gastronomia','humor','modo-maluco','musica','cinema-tv','atualidade','portugal-politico','ciencia-tecnologia','empresas-portuguesas','personalidades','mundo','desafio-visual']){
  const cast=presenterCast(category);assert(cast.name&&cast.portrait&&cast.studio,category)
  assert(cast.photoUrl.startsWith('https://upload.wikimedia.org/wikipedia/commons/'),category)
  assert(cast.photoSource.startsWith('https://commons.wikimedia.org/wiki/File:'),category)
  assert(!m.exports.isCallPresenterIdentity(cast.name,cast.portrait),category)
}
assert.notEqual(presenterCast('futebol-portugues').name,presenterCast('desporto').name)
assert.notEqual(presenterCast('modo-maluco').name,presenterCast('humor').name)
assert.equal(presenterCast('desafio-cidade',{city:'Vila Real',district:'Vila Real'}).territory,'Vila Real')
assert.equal(presenterCast('conquista-do-distrito',{district:'Bragança'}).portrait,'')
assert.equal(presenterCast('guerra-semanal',{district:'Porto'}).name,'Presidência municipal')
assert.equal(presenterCast('geografia',{city:'Lisboa'}).portrait,'tania-ribas-de-oliveira')
console.log('Regional casting: category assets, territorial fallback and explicit original host verified.')

const {resolvePresenterTerritory}=m.exports
assert.deepEqual(resolvePresenterTerritory('conquista-do-distrito',{district:'Vila Real'},{city:'Chaves',district:'Vila Real'}),{city:'Chaves',district:'Vila Real'})
assert.deepEqual(resolvePresenterTerritory('conquista-do-distrito',{district:'Açores'},{city:'Ponta Delgada',district:'Açores'}),{city:'Ponta Delgada',district:'Açores'})
assert.deepEqual(resolvePresenterTerritory('conquista-do-distrito',{district:'Madeira'},{city:'Machico',district:'Madeira'}),{city:'Machico',district:'Madeira'})
assert.deepEqual(resolvePresenterTerritory('conquista-do-distrito',{district:'Porto'},{city:'Chaves',district:'Vila Real'}),{district:'Porto'})
assert.deepEqual(resolvePresenterTerritory('desafio-cidade',{city:'Lagos',district:'Faro'},{city:'Chaves',district:'Vila Real'}),{city:'Lagos',district:'Faro'})
assert.deepEqual(resolvePresenterTerritory('futebol-portugues',{}, {city:'Chaves',district:'Vila Real'}),{})
console.log('Municipal context: own district, islands, explicit city and cross-district fallback verified.')

const categoryKeys=['portugal','historia','geografia','futebol-portugues','desporto','cultura','gastronomia','humor','modo-maluco','musica','cinema-tv','atualidade','portugal-politico','ciencia-tecnologia','empresas-portuguesas','personalidades','mundo','desafio-visual']
assert.equal(new Set(categoryKeys.map(c=>presenterCast(c).name)).size,categoryKeys.length)
assert(m.exports.isCallPresenterIdentity('Mariza'))
assert(m.exports.isCallPresenterIdentity('Cristiano Ronaldo'))
assert(!m.exports.isCallPresenterIdentity('António Zambujo'))
console.log('18 category hosts are unique and disjoint from the telephone directory.')
