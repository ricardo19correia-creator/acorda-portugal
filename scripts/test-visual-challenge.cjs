// Canonical registry, actual media, XP validation, strict visual-only selection and legacy lookup.
require('../build-support/prepare-visual-assets.cjs')
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript')
const root = path.resolve(__dirname, '..'), originalLoad = Module._load
Module._load = function (name, parent, main) {
  if (name === '@/lib/firebase') return {db: {},auth:{}}
  if (name.startsWith('@/')) name = path.join(root, name.slice(2))
  return originalLoad.call(this, name, parent, main)
}
require.extensions['.ts'] = (m,f) => m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f)
const { VISUAL_QUESTIONS, RETIRED_VISUAL_QUESTIONS, VISUAL_SUBTHEMES, isPlayableVisualQuestion, visualQuestionPool, countChallenge, oddChallenge, sequenceChallenge, DIAGRAM_COUNT } = require('../lib/visual-questions')
const { renderVisualDiagram, visualDiagramIds } = require('../lib/visual-diagrams')
const { QuestionRegistry } = require('../lib/question-system/registry')
const { loadQuestionsPool, selectBalancedMatchQuestions } = require('../src/lib/questionEngine')
const { getEmergencyQuestionsForCategory, formatSessionQuestion } = require('../lib/game-session')
const { isVerifiedAnswer } = require('../lib/xp-integrity')
const { getCanonicalCategory } = require('../lib/category-registry')
const registry = QuestionRegistry.getInstance()
const sharp = require('sharp')
;(async()=>{
  const photos=require('../lib/data/visual-photos.json')
  assert.equal(VISUAL_QUESTIONS.length,500)
  assert.equal(photos.length,473)
  assert.equal(VISUAL_QUESTIONS.length,photos.length+27)
  assert.deepEqual([...new Set(VISUAL_QUESTIONS.map(q=>q.difficulty))].sort(),[1,2,3,4,5])
  assert.equal(new Set(photos.map(p=>p.answer.toLocaleLowerCase('pt-PT'))).size,photos.length)
  assert.ok(photos.slice(90).every(p=>p.difficulty>=1&&p.difficulty<=5&&p.alternatives.length===3&&/^https:\/\/commons\.wikimedia\.org\//.test(p.sourceUrl)&&p.artist&&p.license))
  assert.equal(RETIRED_VISUAL_QUESTIONS.length, 72)
  for (const q of RETIRED_VISUAL_QUESTIONS) {
    assert.ok(!isPlayableVisualQuestion(q))
    assert.ok(registry.getById(q.id), 'retired visual ID must remain resolvable')
  }
  assert.ok(VISUAL_QUESTIONS.every(q => !/\/v1-(count|odd|sequence)-/.test(q.image)))
  assert.equal(new Set(VISUAL_QUESTIONS.map(q=>q.id)).size, VISUAL_QUESTIONS.length)
  assert.equal(new Set(VISUAL_QUESTIONS.map(q=>q.image)).size, VISUAL_QUESTIONS.length)
  const pool = loadQuestionsPool('desafio-visual', 2)
  assert.equal(pool.length, VISUAL_QUESTIONS.length)
  assert.equal(registry.getAllQuestions().filter(q=>q.category==='desafio-visual').length, VISUAL_QUESTIONS.length)
  assert.ok(registry.getById('desafio-visual_0001'), 'legacy XP validation still resolves retired question')
  assert.ok(!registry.getJogarTudo().some(q=>q.category==='desafio-visual'))
  for (const q of pool) {
    assert.ok(isPlayableVisualQuestion(q))
    assert.ok(q.question.length < 45 && q.question.endsWith('?'))
    assert.equal(new Set(q.options).size,4)
    assert.equal(getCanonicalCategory(q.category,q.subcategory,q.id,q.question),'desafio-visual')
    const canonical=registry.getQuestionById(q.id)
    assert.ok(isVerifiedAnswer(canonical,{selectedOption:'A',selectedAnswerText:q.options[q.correctAnswer]}))
    const session = formatSessionQuestion(q,0,10)
    assert.equal(session.image,q.image)
    assert.equal(session.options[session.correctAnswer].text,q.options[q.correctAnswer])
    if(q.image.endsWith('.webp')) {
      const file = path.join(root,'public',q.image)
      const metadata = await sharp(file).metadata()
      assert.equal(metadata.format,'webp')
      assert.ok(metadata.width>100 && metadata.height>100)
    } else {
      const svg=renderVisualDiagram(q.image.split('/').pop())
      assert.ok(svg?.startsWith('<svg'))
      const metadata=await sharp(Buffer.from(svg)).png().toBuffer({resolveWithObject:true})
      assert.ok(metadata.info.width>100 && metadata.info.height>100)
    }
  }
  for(const sub of VISUAL_SUBTHEMES) {
    const pool=loadQuestionsPool('desafio-visual',2,sub)
    assert.ok(pool.length>=7)
    assert.ok(pool.every(q=>q.subcategory===sub && isPlayableVisualQuestion(q)))
  }
  assert.ok(loadQuestionsPool('Desafio Visual',2,'subtema-antigo').every(isPlayableVisualQuestion))
  assert.ok(visualQuestionPool('subtema-antigo',[]).every(isPlayableVisualQuestion))
  assert.ok(getEmergencyQuestionsForCategory('desafio-visual').every(isPlayableVisualQuestion))
  const seen=new Set()
  for(let n=0;n<10;n++){
    const match=selectBalancedMatchQuestions(pool,10,seen,false)
    assert.equal(match.length,10)
    assert.ok(match.every(q=>!seen.has(q.id)))
    assert.equal(new Set(match.map(q=>q.id)).size,10)
    match.forEach(q=>seen.add(q.id))
    assert.ok(new Set(match.map(q=>q.subcategory)).size>=5)
  }
  for (let i=0;i<DIAGRAM_COUNT;i++){
    const count=countChallenge(i)
    assert.equal(count.cells.filter(c=>c===0).length,count.target)
    assert.ok(oddChallenge(i).odd>=0 && oddChallenge(i).odd<4)
    const seq=sequenceChallenge(i)
    assert.equal(seq.choices[seq.answer-1],seq.directions[3])
  }
  assert.equal(visualDiagramIds().length,99)
  assert.equal(renderVisualDiagram('v1-count-99'),null)
  assert.equal(renderVisualDiagram('v1-district-99'),null)
  console.log('PASS: expanded canonical image-only questions, decoded WebP assets, 27 playable map diagrams (72 retired diagram IDs retained), balanced no-repeat selection, visual fallback, canonical answers and XP category.')
})().catch(err=>{console.error(err);process.exitCode=1})
