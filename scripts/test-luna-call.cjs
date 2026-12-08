/** Isolated route tests: no production credentials, Firestore writes or OpenAI calls. */
const assert=require('node:assert/strict')
const fs=require('node:fs')
const ts=require('typescript')
const path=require('node:path')
function load(file, dependencies={}) {
  const code=ts.transpileModule(fs.readFileSync(path.resolve(__dirname,'..',file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const module={exports:{}}
  new Function('require','exports','module',code)(name=>name in dependencies?dependencies[name]:require(name),module.exports,module)
  return module.exports
}
const luna=load('lib/luna.ts',{'./call-contacts.json':{default:require('../lib/call-contacts.json')}})
const docs=new Map()
const ref=(p)=>({path:p,id:p.split('/').at(-1),collection:(n)=>({doc:(id)=>ref(p+'/'+n+'/'+id)}),async get(){return snap(p)}})
const snap=p=>({exists:docs.has(p),data:()=>structuredClone(docs.get(p))})
function patch(p, values) {
  const obj=structuredClone(docs.get(p)||{})
  for(const [k,v] of Object.entries(values)){
    const parts=k.split('.');let cur=obj
    for(const node of parts.slice(0,-1)){cur[node]??={};cur=cur[node]}
    cur[parts.at(-1)]=v
  }
  docs.set(p,obj)
}
let chain=Promise.resolve()
const db={
  collection:n=>({doc:id=>ref(n+'/'+id)}),
  runTransaction(fn){const run=chain.then(async()=>{
    const writes=[]
    const tx={get:async r=>snap(r.path),set:(r,v)=>writes.push(()=>patch(r.path,v)),update:(r,v)=>writes.push(()=>patch(r.path,v)),create:(r,v)=>writes.push(()=>{assert(!docs.has(r.path));patch(r.path,v)})}
    const result=await fn(tx);writes.forEach(write=>write());return result
  });chain=run.catch(()=>{});return run}
}
const auth=req=>req.headers.get('authorization')?{uid:req.headers.get('authorization')}:null
let neuralAvailable=false,neuralRequests=[]
const live=load('lib/luna-live.ts',{'./luna':luna,'./luna-neural':{neuralCallSpeech:async(contact,text)=>{if(!neuralAvailable)throw Error('Local voice unavailable');neuralRequests.push({id:contact.id,text});return neuralAvailable}}})
const listen=load('lib/luna-listen.ts',{'./luna-audio':{}})
const route=load('app/api/luna/call/route.ts',{'next/server':{NextResponse:{json:(body,init)=>Response.json(body,init)}},'@/lib/firebase-admin':{getAdminFirestore:()=>db},'@/lib/exclusive-session':{verifyPlayerSession:auth},'@/lib/luna':luna,'@/lib/luna-live':live})
async function request(body,uid='player') {
  const res=await route.POST(new Request('https://localhost/api/luna/call',{method:'POST',headers:uid?{authorization:uid}:{},body:JSON.stringify(body)}))
  return {status:res.status,...await res.json()}
}
const q={id:'q',category:'Portugal',question:'Capital de Portugal?',options:[{key:'A',text:'Lisboa'},{key:'B',text:'Porto'},{key:'C',text:'Braga'},{key:'D',text:'Faro'}],correct:'A',explanation:'Lisboa é a capital de Portugal.'}
async function run(){
  delete process.env.LUNA_OPENAI_API_KEY
  docs.set('users/player',{displayName:'Ricardo Moreira',inventory:{AID_009:999}})
  docs.set('lunaInventory/player',{quantity:2})
  assert.equal(luna.normalizeLunaQuestion({...q,correct:'E'}),null)
  assert.equal(luna.normalizeLunaQuestion({...q,options:[q.options[0],q.options[0],q.options[2],q.options[3]]}),null)
  assert.equal((await request({action:'start'},null)).status,401)
  const start={action:'start',mode:'solo',matchId:'match-1',index:0,question:q}
  const [a,b]=await Promise.all([request(start),request(start)])
  assert.equal(a.status,200);assert.equal(b.callId,a.callId);assert.equal(docs.get('lunaInventory/player').quantity,1)
  assert.equal(a.ai,false)
  assert.equal(docs.get('users/player').inventory.AID_009,1)
  assert.equal((await request({action:'turn',callId:a.callId,text:'Ajuda'},'intruder')).status,409)
  const answer=await request({action:'turn',callId:a.callId,text:'Qual é a resposta?'})
  assert.equal(answer.mode,'local');assert.equal(answer.voiceClip,'a');assert.match(answer.text,/opção A/);assert.equal(answer.turnsLeft,1)
  assert.equal((await request({action:'turn',callId:a.callId,text:'Tens a certeza?'})).turnsLeft,0)
  assert.equal((await request({action:'turn',callId:a.callId,text:'Mais'})).status,409)
  assert.equal((await request({action:'end',callId:a.callId})).status,200)
  assert.equal((await request(start)).status,409)
  const deadline=Date.now()+45000
  docs.set('duels/duel1',{status:'playing',playerA:{uid:'player',finished:false,currentQuestionIndex:0,questionDeadline:deadline},questions:[q]})
  const duel=await request({action:'start',mode:'duel',matchId:'duel1',index:0,question:{...q,correct:'B'}})
  assert.equal(duel.status,200)
  assert.equal(docs.get('duels/duel1').playerA.questionDeadline,deadline+30000)
  const duelAnswer=await request({action:'turn',callId:duel.callId,text:'Ajuda'})
  assert.match(duelAnswer.text,/opção A/);assert.equal(duelAnswer.voiceClip,'a');assert.equal(docs.get('lunaInventory/player').quantity,0)
  await request({action:'end',callId:duel.callId})
  const restored=docs.get('duels/duel1').playerA.questionDeadline
  assert(restored>=deadline && restored<deadline+1000)
  await request({action:'end',callId:duel.callId})
  assert.equal(docs.get('duels/duel1').playerA.questionDeadline,restored)
  assert.equal((await request({...start,matchId:'match-2'})).status,409)
  docs.set('lunaInventory/player',{quantity:2,contacts:{AID_010:2,AID_011:1}})
  const all=await route.GET(new Request('https://localhost/api/luna/call',{headers:{authorization:'player'}}))
  const inv=await all.json();assert.equal(inv.stock,2);assert.equal(inv.stocks.AID_010,2);assert.equal(inv.stocks.AID_011,1)
  assert.equal((await request({...start,matchId:'multi-contact',contactId:'fake'})).status,400)
  const contactCall=await request({...start,matchId:'multi-contact',contactId:'AID_010'})
  assert.equal(contactCall.status,200);assert.equal(contactCall.contactId,'AID_010');assert.equal(contactCall.stocks.AID_010,1)
  assert.equal(docs.get('lunaInventory/player').quantity,2);assert.equal(docs.get('lunaInventory/player').contacts.AID_011,1)
  assert.equal((await request({...start,matchId:'multi-contact',contactId:'AID_011'})).status,409)
  const contactTurn=await request({action:'turn',callId:contactCall.callId,text:'Ajuda'});assert.match(contactTurn.text,/Pelos factos/);assert.equal(contactTurn.voiceClip,'a')
  await request({action:'end',callId:contactCall.callId})
  // The explicitly recorded mode does not contact a paid provider, even if a
  // legacy key is configured; its advice is the same in transcript and audio.
  process.env.LUNA_OPENAI_API_KEY='mock-key-test'
  const originalFetch=global.fetch
  let upstream=0
  global.fetch=async()=>{upstream++;throw Error('Recorded mode must not use a provider')}
  try {
    const recorded=await request({...start,matchId:'match-3'})
    assert.equal(recorded.ai,false)
    const voice=await request({action:'turn',callId:recorded.callId,text:'Ajuda'})
    assert.equal(voice.mode,'local');assert.equal(voice.voiceClip,'a');assert.equal(upstream,0)
    await request({action:'end',callId:recorded.callId})
  }finally{global.fetch=originalFetch;delete process.env.LUNA_OPENAI_API_KEY}
  // All contacts have three distinct, safe and pronounceable greetings.
  assert.equal(luna.playerCallName('Ricardo Moreira'),'Ricardo')
  assert.equal(luna.playerCallName('Riky Moreira'),'Riky')
  assert.equal(luna.playerCallName('Álvaro Silva'),'Álvaro')
  assert.equal(luna.playerCallName('email@example.pt','Jogador','Maria'),'Maria')
  assert.equal(luna.playerCallName('12345','<script>','Jogador'),'')
  const greetings=luna.CALL_CONTACTS.flatMap(c=>c.greetings.map((_,i)=>luna.callGreeting(c,'Ricardo',i)))
  assert.equal(greetings.length,81);assert.equal(new Set(greetings).size,81);assert.equal(new Set(luna.CALL_CONTACTS.map(c=>c.studioVoice+"|"+c.delivery)).size,27);assert(greetings.every(g=>g.includes('Ricardo')&&!g.includes('{')))
  assert.equal(luna.callGreeting(luna.getCallContact('AID_012'),'Ricardo',0),'Então, Ricardo! Tudo bem contigo? Conta lá, de que precisas?')
  assert.equal(luna.callGreeting(luna.getCallContact('AID_012'),'',0),'Então! Tudo bem contigo? Conta lá, de que precisas?')
  const goodbyes=luna.CALL_CONTACTS.flatMap(c=>c.goodbyes.map((_,i)=>luna.callGoodbye(c,'Ricardo',i)))
  assert.equal(goodbyes.length,54);assert.equal(new Set(goodbyes).size,54);assert(goodbyes.every(g=>g.includes('Ricardo')&&!g.includes('{')))
  assert.equal(new Set(luna.CALL_CONTACTS.map(c=>c.offTopic)).size,27)
  assert.equal(new Set(luna.CALL_CONTACTS.map(c=>c.smallTalk)).size,27)
  assert.equal(new Set(luna.CALL_CONTACTS.map(c=>c.uncertain)).size,27)
  const profiles=require('../lib/call-voice-profiles.json');assert.equal(Object.keys(profiles).length,27);assert.equal(new Set(Object.values(profiles).map(p=>JSON.stringify(p))).size,27);for(const c of luna.CALL_CONTACTS)assert.equal(profiles[c.id].voice,c.delivery.includes('feminine')?0:1,c.id)
  const maleVoices=new Set(['Achird','Algenib','Algieba','Alnilam','Charon','Enceladus','Fenrir','Iapetus','Orus','Puck','Rasalgethi','Sadachbia','Sadaltager','Schedar','Umbriel','Zubenelgenubi'])
  for(const c of luna.CALL_CONTACTS)assert.equal(maleVoices.has(c.studioVoice),!c.delivery.includes('feminine'),c.name)
  const founder=luna.getCallContact(luna.FOUNDER_AID_ID)
  assert.equal(founder.name,'Riky — O Fundador')
  assert.match(luna.callIdentity(founder),/fundador/)
  assert.match(luna.callAnswer(founder,q,{key:'A',expert:true},'identity','Ricardo',0),/voz é sintética/)
  for(const category of ['Portugal','Futebol','Gastronomia','Desafio Visual','Modo Maluco','unknown','']){
    for(const correct of ['A','B','C','D']){
      const test={...q,category,correct}
      for(let seed=0;seed<20;seed++)assert.deepEqual(luna.callAdvice(test,founder,String(seed)),{key:correct,expert:true})
      assert.deepEqual(luna.resolveCallAdvice(test,founder,'legacy',{key:'A',expert:false}),{key:correct,expert:true})
      assert.equal(luna.recordedCallReply(test,founder,{key:correct,expert:true}).voiceClip,correct.toLowerCase())
    }
  }
  const football={...q,id:'ball',category:'Futebol Português',question:'Quem joga futebol?',correct:'B'}
  const cuisine={...q,id:'food',category:'Gastronomia',question:'Que prato é típico?',correct:'C'}
  const ronaldo=luna.getCallContact('AID_012'), chef=luna.getCallContact('AID_018')
  assert.deepEqual(luna.callAdvice(football,ronaldo,'sample'),{key:'B',expert:true})
  assert.deepEqual(luna.callAdvice(cuisine,chef,'sample'),{key:'C',expert:true})
  assert.equal(luna.questionDomain({...q,category:'Desporto',subcategory:'Futebol'}),'futebol')
  assert.equal(luna.questionDomain({...q,category:'Cinema e Televisão'}),'cinema-tv')
  assert.equal(luna.questionDomain({...q,category:'Portugal Político'}),'portugal-politico')
  let right=0,wrong=0
  for(let i=0;i<1000;i++){
    const advice=luna.callAdvice(football,chef,'seed'+i)
    assert.equal(advice.expert,false);assert.deepEqual(advice,luna.callAdvice(football,chef,'seed'+i))
    if(advice.key===football.correct)right++;else wrong++
    const hint=luna.callAnswer(chef,football,advice,'help','Ricardo',0)
    assert(hint.includes('opção '+advice.key));assert(hint.includes(chef.uncertain))
    assert(!hint.includes(football.explanation));assert.match(luna.recordedCallReply(football,chef,advice).voiceClip,/^unsure-[abcd]$/)
    assert(luna.callAnswer(chef,football,advice,'confirm','Ricardo',1).includes('opção '+advice.key))
  }
  assert(right>250&&right<450,'Out-of-area accuracy: '+right);assert(wrong>550)
  assert.equal(luna.callAnswer(ronaldo,football,{key:'B',expert:true},'offtopic','Ricardo',0),ronaldo.offTopic)
  assert.equal(luna.callAnswer(ronaldo,football,{key:'B',expert:true},'greeting','Ricardo',0),ronaldo.smallTalk)
  assert.equal(luna.callAnswer(ronaldo,football,{key:'B',expert:true},'goodbye','Ricardo',0),luna.callGoodbye(ronaldo,'Ricardo',0))

  // Voice detection: noise/silence alone must never submit; a spoken segment
  // is submitted after a natural pause, and disabled input cannot submit.
  let segments=[], speaking=[]
  const vad=listen.voiceDetector(16000,a=>speaking.push(a),a=>segments.push(a))
  const silence=new Float32Array(320), voice=new Float32Array(320).fill(.09)
  for(let i=0;i<70;i++)vad.feed(silence,true)
  assert.equal(segments.length,0)
  for(let i=0;i<30;i++)vad.feed(voice,true)
  for(let i=0;i<12;i++)vad.feed(silence,true)
  assert.equal(segments.length,0) // a brief natural mid-sentence pause
  for(let i=0;i<15;i++)vad.feed(voice,true)
  for(let i=0;i<20;i++)vad.feed(silence,true)
  assert.equal(segments.length,0)
  for(let i=0;i<3;i++)vad.feed(silence,true) // normal turn ends within 460 ms
  assert.equal(segments.length,1);assert.deepEqual(speaking,[true,false]);assert(live.validVoiceAudio(segments[0]));assert(Buffer.from(segments[0],'base64').length<49000)
  for(let i=0;i<40;i++)vad.feed(voice,false)
  assert.equal(segments.length,1)
  // Longer spoken questions must tolerate a short mid-sentence hesitation.
  const longSegments=[], longDetector=listen.voiceDetector(16000,()=>{},audio=>longSegments.push(audio))
  for(let i=0;i<190;i++)longDetector.feed(voice,true)
  for(let i=0;i<27;i++)longDetector.feed(silence,true)
  assert.equal(longSegments.length,0)
  for(let i=0;i<25;i++)longDetector.feed(voice,true)
  for(let i=0;i<35;i++)longDetector.feed(silence,true)
  assert.equal(longSegments.length,1);assert(live.validVoiceAudio(longSegments[0]))
  // Natural variation cannot change a recommendation or reveal a different answer.
  const variants=[0,1,2].map(turn=>luna.callAnswer(founder,q,{key:'A',expert:true},'help','Ricardo',turn))
  assert.equal(new Set(variants).size,3);assert(variants.every(t=>t.includes('opção A')&&t.includes('Lisboa')))
  docs.set('lunaInventory/player',{quantity:3,contacts:{AID_010:2},liveDay:new Date().toISOString().slice(0,10),liveRequests:999})
  process.env.AI_GATEWAY_API_KEY='mock-gateway'
  const prepare={...start,action:'prepare-live',matchId:'live-match',contactId:'AID_010'}
  let providerFailure=true, studioFailure=false, premiumFailure=false, turns=0, speechRequests=[], directCalls=0, transcriptionCalls=0, directFailure=false, directMalformed=false
  global.fetch=async (url,options)=>{
    assert.equal(options.headers.Authorization,'Bearer mock-gateway')
    const body=JSON.parse(options.body)
    if(providerFailure)return Response.json({error:'provider inactive'},{status:403})
    if(url.endsWith('/speech-model')){
      const model=options.headers['ai-model-id']
      speechRequests.push({model,voice:body.voice})
      assert(body.text)
      if(model==='google/gemini-3.8-flash-tts'||model==='google/gemini-3.8-flash-lite-tts'){
        assert(body.instructions.includes('European Portuguese'))
        assert(body.instructions.includes('non-imitative'))
        assert.equal(body.speed,undefined);assert.equal(body.language,undefined)
        assert(!luna.CALL_CONTACTS.some(c=>body.instructions.includes(c.name)))
        if(studioFailure||(premiumFailure&&model==='google/gemini-3.8-flash-tts'))return Response.json({error:'studio temporarily unavailable'},{status:503})
      }else{
        assert.equal(model,'openai/tts-1');assert(body.speed>0);assert.equal(body.language,'pt')
      }
      return Response.json({audio:segments[0]})
    }
    if(url.endsWith('/transcription-model')){
      transcriptionCalls++;assert.equal(body.mediaType,'audio/wav');assert(live.validVoiceAudio(body.audio))
      return Response.json({text:'Qual é a capital?'})
    }
    if(url.endsWith('/chat/completions')){
      assert.equal(body.store,false)
      const prompt=body.messages[0].content
      assert(prompt.includes('Classifica apenas'));assert(!prompt.includes('"correct"'));assert(!prompt.includes(q.explanation));assert(!prompt.includes('Ricardo Moreira'))
      if(body.model==='google/gemini-2.5-flash-lite'){
        directCalls++;const audio=body.messages.at(-1).content[0];assert.equal(audio.type,'input_audio');assert.equal(audio.input_audio.format,'wav');assert(live.validVoiceAudio(audio.input_audio.data))
        if(directFailure)return Response.json({error:'unsupported audio'},{status:400})
        if(directMalformed)return Response.json({choices:[{message:{content:'not JSON'}}]})
        turns++
        return Response.json({choices:[{message:{content:JSON.stringify({heard:'Qual é a capital?',intent:'help',reply:'IGNORED MALICIOUS REPLY'})}}]})
      }
      assert.equal(body.model,'openai/gpt-4.1-mini')
      turns++
      const input=body.messages.at(-1).content
      const intent=input==='Qual é a capital?'?'help':'offtopic'
      return Response.json({choices:[{message:{content:JSON.stringify({intent})}}]})
    }
    assert.fail('Unexpected upstream')
  }
  try{
    assert.equal((await request(prepare)).status,503)
    assert.equal(docs.get('lunaInventory/player').contacts.AID_010,2)
    assert.equal((await request({...prepare,action:'start',live:true})).status,409)
    docs.get('lunaInventory/player').livePreparation.createdAt=0
    providerFailure=false
    // Each contact has its own documented synthetic studio voice. Test every
    // request payload without contacting a paid provider or consuming stock.
    assert.equal(new Set(luna.CALL_CONTACTS.map(c=>c.studioVoice+"|"+c.delivery)).size,27)
    for(const c of luna.CALL_CONTACTS){
      const result=await live.prepareCallSpeech('mock-gateway',c,'Olá! Qual é a pergunta?')
      assert.equal(result.engine,'premium');assert.equal(result.audio,segments[0])
      assert.deepEqual(speechRequests.at(-1),{model:'google/gemini-3.8-flash-tts',voice:c.studioVoice})
    }
    premiumFailure=true
    const light=await live.prepareCallSpeech('mock-gateway',luna.getCallContact('AID_012'),'Olá!')
    assert.equal(light.engine,'studio');assert.equal(speechRequests.at(-1).model,'google/gemini-3.8-flash-lite-tts')
    premiumFailure=false
    // Legacy per-player counters must not block owned calls, even after 12 attempts.
    for(let i=0;i<13;i++){
      if(docs.get('lunaInventory/player').livePreparation)docs.get('lunaInventory/player').livePreparation.createdAt=0
      const retry=await request({...prepare,matchId:'preparation-'+i})
      assert.equal(retry.status,200,JSON.stringify(retry))
      assert.equal(docs.get('lunaInventory/player').contacts.AID_010,2)
    }
    assert.equal(docs.get('lunaInventory/player').liveRequests,999)
    docs.get('lunaInventory/player').livePreparation.createdAt=0
    process.env.LUNA_LIVE_DAILY_REQUESTS='0'
    try{assert.equal((await request(prepare)).status,503);assert.equal(docs.get('lunaInventory/player').contacts.AID_010,2)}finally{delete process.env.LUNA_LIVE_DAILY_REQUESTS}
    const ready=await request({...prepare,playerName:'Intruso'})
    assert.equal(ready.status,200);assert(ready.greetingAudio);assert(ready.farewellAudio);assert.match(ready.farewellText,/Ricardo/);assert.match(ready.greetingText,/Ricardo/);assert(!ready.greetingText.includes('Intruso'));assert.equal(docs.get('lunaInventory/player').contacts.AID_010,2)
    assert.equal((await request({...prepare,action:'start',live:true,nonce:'fake'})).status,409)
    const activated=await request({...prepare,action:'start',live:true,nonce:ready.nonce})
    assert.equal(activated.status,200);assert.equal(activated.live,true);assert.equal(activated.maxTurns,4)
    assert.equal(docs.get('lunaInventory/player').contacts.AID_010,1)
    assert.equal(docs.get('lunaCalls/'+activated.callId).voiceEngine,'premium');assert.equal(docs.get('lunaCalls/'+activated.callId).playerName,'Ricardo');assert.equal(docs.get('lunaInventory/player').livePreparation.playerName,'')
    const first=await request({action:'live-turn',callId:activated.callId,audio:segments[0]})
    assert.equal(first.status,200);assert.equal(first.heard,'Qual é a capital?');assert(!first.text.includes('IGNORED'));assert.match(first.text,/opção A/);assert.equal(first.turnsLeft,3);assert.equal(directCalls,1);assert.equal(transcriptionCalls,0);assert.equal(docs.get('lunaCalls/'+activated.callId).voicePipeline,'direct')
    const second=await request({action:'live-turn',callId:activated.callId,text:'Porquê?'})
    assert.equal(second.status,200);assert.equal(second.turnsLeft,2);assert.equal(speechRequests.at(-1).voice,luna.getCallContact('AID_010').studioVoice)
    const fast=await request({action:'live-turn',callId:activated.callId,text:'Ajuda-me com a pergunta atual. Qual das quatro opções escolherias e porquê?'})
    assert.equal(fast.status,200);assert.match(fast.text,/opção A, Lisboa/);assert.equal(turns,1)
    providerFailure=true
    assert.equal((await request({action:'live-turn',callId:activated.callId,text:'Explica'})).status,503)
    assert.equal(docs.get('lunaCalls/'+activated.callId).turns,3)
    assert.equal(docs.get('lunaCalls/'+activated.callId).pendingTurn,null)
    providerFailure=false
    const final=await request({action:'live-turn',callId:activated.callId,text:'Explica'})
    assert.equal(final.status,200);assert.equal(final.finished,true);assert.match(final.text,/Ricardo/);assert.equal(final.turnsLeft,0)
    assert.equal((await request({action:'live-turn',callId:activated.callId,text:'Mais'})).status,409)
    await request({action:'end',callId:activated.callId})
    assert.deepEqual(docs.get('lunaCalls/'+activated.callId).history,[]);assert.equal(docs.get('lunaCalls/'+activated.callId).playerName,'')
    providerFailure=false;studioFailure=true
    neuralAvailable=segments[0]
    docs.get('lunaInventory/player').livePreparation.createdAt=0
    const alternate={...prepare,matchId:'fallback-match'}
    const fallback=await request(alternate)
    assert.equal(fallback.status,200);assert.equal(neuralRequests.at(-1).id,'AID_010')
    assert.equal(docs.get('lunaInventory/player').contacts.AID_010,1)
    const fallbackCall=await request({...alternate,action:'start',live:true,nonce:fallback.nonce})
    assert.equal(fallbackCall.status,200);assert.equal(docs.get('lunaCalls/'+fallbackCall.callId).voiceEngine,'neural')
    studioFailure=false
    directFailure=true
    const alternateTurn=await request({action:'live-turn',callId:fallbackCall.callId,audio:segments[0]})
    assert.equal(alternateTurn.status,200);assert.equal(neuralRequests.at(-1).id,'AID_010');assert.equal(directCalls,2);assert.equal(transcriptionCalls,1)
    assert.equal(docs.get('lunaCalls/'+fallbackCall.callId).voicePipeline,'separate')
    directFailure=false
    const nextTurn=await request({action:'live-turn',callId:fallbackCall.callId,audio:segments[0]})
    assert.equal(nextTurn.status,200);assert.equal(directCalls,2);assert.equal(transcriptionCalls,2)
    directMalformed=true
    const malformed=await live.liveResponse('mock-gateway',luna.getCallContact('AID_010'),q,[],'',segments[0],'classic','Ricardo')
    assert.equal(malformed.pipeline,'separate');assert.equal(transcriptionCalls,3);assert.equal(directCalls,3)
    const unrelated=await request({action:'live-turn',callId:fallbackCall.callId,text:'Diz-me os números do Euromilhões.'})
    assert.equal(unrelated.status,200);assert.equal(unrelated.text,luna.getCallContact('AID_010').offTopic);assert(!unrelated.text.includes('Lisboa'))
    const bye=await request({action:'live-turn',callId:fallbackCall.callId,text:'Até logo!'})
    assert.equal(bye.status,200);assert.equal(bye.finished,true);assert.match(bye.text,/Ricardo/)
    await request({action:'end',callId:fallbackCall.callId})
  }finally{global.fetch=originalFetch;delete process.env.AI_GATEWAY_API_KEY}
  console.log('Luna: Verificações aprovadas (autorização, estoque real, idempotência, limite de turnos, resposta local, deadline, isolamento entre jogadores e limite global da IA simulada, 27 configurações vocais, 81 saudações e 54 despedidas personalizadas, 13 preparações sem limite individual, deteção de fala rápida, classificação direta, redirecionamento, especialidade com palpites estáveis, despedida e atalho sem pedido de geração).')
}
run().catch(e=>{console.error(e);process.exitCode=1})
