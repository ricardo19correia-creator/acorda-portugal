const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const base = process.env.ACORDA_TEST_BASE || root
const localModules = new Map()
const resolve = (relative) => [root, base].flatMap(dir => ['', '.ts', '.tsx', '.js', '/index.ts'].map(ext => path.resolve(dir, relative + ext)))
  .find(file => fs.existsSync(file) && fs.statSync(file).isFile())
function load(id, from) {
  if (!id.startsWith('@/') && !id.startsWith('.')) return require(id)
  const relative = id.startsWith('@/') ? id.slice(2) : path.join(path.relative(from.startsWith(root + '/') ? root : base, path.dirname(from)), id)
  const file = resolve(relative)
  if (!file) throw Error('Missing fixture: ' + relative)
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'))
  if (localModules.has(file)) return localModules.get(file).exports
  const mod = {exports: {}}
  localModules.set(file, mod)
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions: {target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true}}).outputText
  new Function('require', 'module', 'exports', code)(name => load(name, file), mod, mod.exports)
  return mod.exports
}
;(async () => {
  const {GET} = load('@/app/api/questions/count/route', '')
  const {MAIN_CATEGORIES} = load('@/lib/categories-data', '')
  const {registry} = load('@/lib/question-system/registry', '')
  const {eligibleQuestion, selectFreshQuestions, uniquePlayableQuestions} = load('@/lib/question-system/fresh-selection', '')
  const {isVisualCategory, visualQuestionPool} = load('@/lib/visual-questions', '')
  const response = await GET()
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.success, true)
  assert.ok(!Object.hasOwn(body.categories,'desafia-o-futuro'))
  assert.ok(body.categories['desafio-visual'] > 0)
  assert.equal(Object.keys(body.categories).length, MAIN_CATEGORIES.length)
  for (const {slug} of MAIN_CATEGORIES) {
    const pool = registry.getTemaCompleto(slug)
    const playable = isVisualCategory(slug) ? visualQuestionPool(undefined, pool) : pool.filter(q => !isVisualCategory(q.category))
    const complete = uniquePlayableQuestions(playable)
    const round = selectFreshQuestions(playable, 10)
    assert.equal(body.categories[slug], complete.length, slug)
    const allIds = new Set(complete.map(q => q.id))
    assert.ok(round.every(q => eligibleQuestion(q) && allIds.has(q.id)), slug)
  }
  const sample = registry.getTemaCompleto('portugal').find(q=>eligibleQuestion(q))
  assert.equal(uniquePlayableQuestions([sample, sample, {...sample,id:'draft',status:'draft'}, {...sample,id:'expired',validUntil:'2000-01-01'}]).length, 1)
  console.log('PASS: catalog shows the official eligible set, excluding expired and duplicate questions; Future is no longer a playable category.')
  console.log(JSON.stringify(body.categories))
})().catch(err=>{console.error(err);process.exitCode=1})
