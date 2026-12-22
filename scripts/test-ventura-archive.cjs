const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vm = require('node:vm')
const moduleExports = {}
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/luna.ts','utf8'), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
}).outputText, {exports:moduleExports,require:()=>require('../lib/call-contacts.json')})
const {venturaGameReply,quickCallIntent,VENTURA_ARCHIVE_CLIPS,venturaArchiveClipUrl,venturaArchiveForIntent,nextVenturaArchive,isVenturaArchive} = moduleExports
const q={options:[{key:'B',text:'Douro'}],explanation:'O rio atravessa a região.'}
const advice={key:'B',expert:true}
assert.equal(isVenturaArchive('AID_019'),true)
assert.equal(isVenturaArchive('AID_009'),false)
assert.equal(VENTURA_ARCHIVE_CLIPS.sinceramente.caption,'Sinceramente.')
assert.equal(Object.keys(VENTURA_ARCHIVE_CLIPS).length,22)
for(const name of Object.keys(VENTURA_ARCHIVE_CLIPS))assert.ok(fs.statSync('public'+venturaArchiveClipUrl(name)).size>500)
assert.equal(venturaArchiveForIntent('greeting',true),'bom-dia')
assert.equal(venturaArchiveForIntent('greeting',false),'obrigado-convite')
assert.equal(venturaArchiveForIntent('help'),'fazer-escolha')
assert.equal(venturaArchiveForIntent('confirm'),'sinceramente')
assert.equal(quickCallIntent('És sempre tão confiante?'),'banter')
assert.equal(quickCallIntent('Estou a brincar!'),'banter')
assert.equal(quickCallIntent('Qual é a resposta?'),'help')
assert.equal(quickCallIntent('Tens a certeza?'),'confirm')
assert.equal(venturaArchiveForIntent('banter'),'um-pouco-talvez')
assert.equal(nextVenturaArchive('um-pouco-talvez',new Set(['um-pouco-talvez'])),'provavelmente')
assert.doesNotMatch(venturaGameReply(q,advice,'banter'),/opção B/)
assert.equal(venturaArchiveForIntent('offtopic'),'nao-sei-dizer')
assert.equal(nextVenturaArchive('nao-sei-dizer',new Set(['nao-sei-dizer'])),'nao-sei-dizer')
assert.match(venturaGameReply(q,advice,'offtopic'),/Só posso ajudar-te com esta pergunta/)
assert.equal(venturaArchiveForIntent('identity'),'deixe-me-so-dizer-isto')
for(const intent of ['help','reason','confirm','greeting','thanks','goodbye','identity','offtopic','banter'])assert.ok(VENTURA_ARCHIVE_CLIPS[venturaArchiveForIntent(intent)])
for (const letter of 'ABCD') {
 const name='letra-'+letter.toLowerCase();
 assert.equal(VENTURA_ARCHIVE_CLIPS[name].caption,'Letra '+letter+' · arquivo');
 assert.equal(venturaArchiveClipUrl(name),'/audio/luna/ventura/'+name+'.mp3');
}
assert.equal(nextVenturaArchive('fazer-escolha',new Set(['fazer-escolha'])),'deixe-me-so-dizer-isto')
assert.equal(nextVenturaArchive('sinceramente',new Set(['sinceramente','eu-vou-ser-sincero'])),'o-futuro-o-dira')
assert.equal(nextVenturaArchive('sinceramente',new Set(['sinceramente','eu-vou-ser-sincero','o-futuro-o-dira'])),'sinceramente')
assert.ok(!['help','confirm','reason'].some(x=>venturaArchiveForIntent(x)==='e-verdade'))
for(const [input,intent] of [['Olá','greeting'],['Qual é a resposta?','help'],['Porque essa opção?','reason'],['Tens a certeza?','confirm'],['Obrigado','thanks'],['És uma pessoa real?','identity'],['Até logo','goodbye']]){
 assert.equal(quickCallIntent(input),intent)
 assert.ok(venturaGameReply(q,advice,intent))
}
assert.equal(moduleExports.VENTURA_CALL_GUIDE.length,16)
for(const example of moduleExports.VENTURA_CALL_GUIDE) {
  assert.equal(quickCallIntent(example.example),example.intent)
  assert.ok(VENTURA_ARCHIVE_CLIPS[venturaArchiveForIntent(example.intent)])
}
for(const letter of 'ABCD'){
  for(const intent of ['help','confirm']) {
    assert.equal(moduleExports.venturaArchiveForGameHint(intent,{key:letter,expert:true}),'letra-'+letter.toLowerCase())
    assert.equal(moduleExports.venturaArchiveForGameHint(intent,{key:letter,expert:false}),'letra-'+letter.toLowerCase())
  }
}
assert.equal(moduleExports.venturaArchiveForGameHint('reason',advice),'nao-sei-dizer')
assert.equal(moduleExports.venturaArchiveForGameHint('greeting',advice),'obrigado-convite')
assert.equal(moduleExports.venturaArchiveForGameHint('offtopic',advice),'nao-sei-dizer')
assert.equal(quickCallIntent('É A, B, C ou D?'),'help')
for(const [phrase,clip] of [['Tens a mania!','provavelmente'],['Essa pista foi péssima!','nao-concordo'],['Estás a fugir à pergunta!','nao-gosto-de-fugir'],['Não acredito em ti!','eu-vou-ser-sincero']]){
  assert.equal(quickCallIntent(phrase),'banter')
  assert.equal(moduleExports.venturaArchiveForGameHint('banter',advice,phrase),clip)
  assert.equal(quickCallIntent('Ó Ventura, '+phrase),'banter')
  assert.ok(!clip.startsWith('letra-'))
}
assert.equal(moduleExports.venturaBanterArchive('És um idiota, vai morrer'),undefined)

for(const [phrase,clip] of [['Achas que vou ganhar?','o-futuro-o-dira'],['Posso fugir à pergunta?','nao-gosto-de-fugir'],['Vais facilitar-me a vida?','provavelmente'],['Posso pedir desconto?','nao-concordo']]){
  assert.equal(quickCallIntent(phrase),'banter')
  assert.equal(moduleExports.venturaArchiveForGameHint('banter',advice,phrase),clip)
  assert.equal(nextVenturaArchive(clip,new Set([clip])),clip)
  assert.ok(!clip.startsWith('letra-'))
}

assert.match(venturaGameReply(q,advice,'help'),/^Sugestão do jogo: opção B/)
assert.match(venturaGameReply(q,advice,'reason'),/atravessa a região/)
assert.match(venturaGameReply(q,{...advice,expert:false},'confirm'),/palpite/)
assert.doesNotMatch(venturaGameReply(q,advice,'offtopic'),/opção B/)
for(const intent of ['help','confirm','reason']){
 const used=new Set()
 const main=venturaArchiveForIntent(intent)
 for(let turn=0;turn<10;turn++){ const id=nextVenturaArchive(main,used);assert.notEqual(id,'nao-tenho-duvidas');assert.ok(!id.startsWith('letra-'));used.add(id) }
}
const modalSource=fs.readFileSync('components/quiz/luna-call-modal.tsx','utf8')
assert.ok(modalSource.includes('[showCaptions,setShowCaptions]=useState(false)'))
assert.ok(modalSource.includes('politicalAid&&showCaptions&&archiveNow'))
assert.ok(modalSource.includes('politicalAid&&showCaptions&&<div'))
assert.ok(modalSource.includes('setReply(data.text)'))
assert.ok(!modalSource.includes('setReply(data.text);setShowCaptions(true)'))
console.log('Passou: arquivo separado, 22 gravações e pista atribuída ao jogo; legendas opcionais.')
