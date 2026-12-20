const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vm = require('node:vm')
const moduleExports = {}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/luna.ts','utf8'), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
}).outputText, {exports:moduleExports,require:()=>require('../lib/call-contacts.json')})
const {venturaGameReply,quickCallIntent,VENTURA_ARCHIVE_CAPTION,VENTURA_ARCHIVE_URL,isVenturaArchive} = moduleExports
const q={options:[{key:'B',text:'Douro'}],explanation:'O rio atravessa a região.'}
const advice={key:'B',expert:true}
assert.equal(isVenturaArchive('AID_019'),true)
assert.equal(isVenturaArchive('AID_009'),false)
assert.equal(VENTURA_ARCHIVE_CAPTION,'Sinceramente.')
assert.ok(fs.statSync('public'+VENTURA_ARCHIVE_URL).size>500)
for(const [input,intent] of [['Olá','greeting'],['Qual é a resposta?','help'],['Porque essa opção?','reason'],['Tens a certeza?','confirm'],['Obrigado','thanks'],['És uma pessoa real?','identity'],['Até logo','goodbye']]){
 assert.equal(quickCallIntent(input),intent)
 assert.ok(venturaGameReply(q,advice,intent))
}
assert.match(venturaGameReply(q,advice,'help'),/^Sugestão do jogo: opção B/)
assert.match(venturaGameReply(q,advice,'reason'),/atravessa a região/)
assert.match(venturaGameReply(q,{...advice,expert:false},'confirm'),/palpite/)
assert.doesNotMatch(venturaGameReply(q,advice,'offtopic'),/opção B/)
console.log('Passou: arquivo separado, sete intenções e pista atribuída ao jogo.')
