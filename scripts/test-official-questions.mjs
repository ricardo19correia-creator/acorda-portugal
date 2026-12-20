import test from 'node:test'
import assert from 'node:assert/strict'
import { officialQuestionPreview, officialQuestionSource, matchesOfficialQuestionPayment, officialQuestionAnswer, OFFICIAL_QUESTION_PRICE_CENTS } from '../lib/official-question.ts'

const model = { question:'Qual é o rio perto do Peso da Régua?', options:['Douro','Mondego','Sado','Tejo'],
  correctIndex:0, explanation:'O rio Douro passa pelo Peso da Régua.', source:'https://example.org/douro', imagePath:'' }
const payment = { mode:'payment', status:'complete', paymentStatus:'paid', currency:'eur',
  quotedCents:OFFICIAL_QUESTION_PRICE_CENTS, amount:299, revision:'current', reference:'current' }
test('a prévia obriga quatro opções distintas, resposta, fonte e imagem local', () => {
  assert.ok(officialQuestionPreview(model))
  assert.equal(officialQuestionPreview({ ...model, options:['Douro',' dOURO ','Sado','Tejo'] }), null)
  assert.equal(officialQuestionPreview({ ...model, correctIndex:4 }), null)
  assert.equal(officialQuestionPreview({ ...model, imagePath:'/images/../../fora.png' }), null)
  assert.equal(officialQuestionSource('https://secret:pass@example.org/'), null)
  assert.equal(officialQuestionSource('javascript:alert(1)'), null)
})
test('só um pagamento integral em euros da revisão aprovada habilita publicação', () => {
  assert.equal(matchesOfficialQuestionPayment(payment), true)
  for (const change of [{ reference:'old' }, { amount:1 }, { amount:null }, { paymentStatus:'unpaid' },
    { currency:'usd' }, { status:'expired' }, { quotedCents:0 }, { mode:'subscription' }])
    assert.equal(matchesOfficialQuestionPayment({ ...payment, ...change }), false)
})
test('só a primeira resposta válida contribui para os resultados', () => {
  assert.deepEqual(officialQuestionAnswer({ pick:0, correctIndex:0, prior:null }), { chosen:0, correct:true, fresh:true })
  assert.deepEqual(officialQuestionAnswer({ pick:0, correctIndex:0, prior:1 }), { chosen:1, correct:false, fresh:false })
  assert.equal(officialQuestionAnswer({ pick:4, correctIndex:0, prior:null }), null)
})
