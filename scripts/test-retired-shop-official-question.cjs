// Regression: withdrawal from the store must not start new submissions or payments.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
const originalLoad = Module._load
let dbCalls = 0
let authenticated = true
Module._load = function (name, parent, main) {
  if (name === '@/lib/firebase-admin') return { getAdminFirestore: () => { dbCalls++; throw new Error('Unapproved datastore access') } }
  if (name === '@/lib/exclusive-session') return { verifyPlayerSession: async () => authenticated ? { uid: 'mock-player' } : null }
  if (name === 'next/navigation') return { redirect: url => { throw new Error('REDIRECT:' + url) } }
  if (name.startsWith('@/')) name = path.join(root, name.slice(2))
  return originalLoad.call(this, name, parent, main)
}
require.extensions['.ts'] = require.extensions['.tsx'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX } }).outputText, f)
const route = require('../app/api/official-questions/route')
const legacyPage = require('../app/loja/pergunta-oficial/page').default
const shopSource = fs.readFileSync(path.join(root, 'app/loja/page.tsx'), 'utf8')
;(async () => {
  process.env.NEXT_PUBLIC_OFFICIAL_QUESTIONS_ENABLED = '1'
  for (const action of ['submit', 'checkout', 'answer']) {
    const response = await route.POST(new Request('https://acordaportugal.pt/api/official-questions', { method:'POST', body: JSON.stringify({ action, id: 'existing-request-for-test', idea: 'A mock question that must not be stored' }) }))
    assert.equal(response.status, 410)
    assert.match((await response.json()).error, /já não está disponível na loja/)
  }
  assert.equal(dbCalls, 0, 'retired actions must exit before database access')
  authenticated = false
  const noSession = await route.POST(new Request('https://acordaportugal.pt/api/official-questions', { method:'POST', body: '{"action":"submit"}' }))
  assert.equal(noSession.status, 401)
  assert.equal(dbCalls, 0)
  assert.throws(() => legacyPage(), /REDIRECT:\/loja/)
  assert.doesNotMatch(shopSource, /\/loja\/pergunta-oficial|A Tua Pergunta Oficial|Propõe uma curiosidade/)
  assert.match(shopSource, /<aside[^>]*aria-label="Estado do teste fechado"/)
  assert.match(shopSource, /As compras com dinheiro real ainda não estão disponíveis e serão ativadas numa futura atualização/)
  assert.match(shopSource, /Podes continuar a utilizar as tuas Acordas na loja/)
  console.log('PASS: closed-testing notice, no store shortcut, legacy redirect, authenticated new submission/checkout and community round blocked before database access.')
})().catch(err => { console.error(err); process.exitCode = 1 })
