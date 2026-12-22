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
  process.env.AI_GATEWAY_API_KEY='test-only'
  docs.set('users/player',{displayName:'Teste',inventory:{AID_019:3}})
  docs.set('lunaInventory/player',{contacts:{AID_019:3}})
  const setup={mode:'solo',matchId:'archive-live',index:0,contactId:'AID_019',
    question:{...q,category:'portugal-politico'}}
  const originalFetch=global.fetch
  let mockCalls=0, noSpeech=false, heardPhrase='Qual é a resposta?'
  global.fetch=async (url,options)=>{
    mockCalls++
    if(noSpeech&&url.endsWith('/v4/ai/transcription-model'))return Response.json({text:''})
    assert.match(url,/\/v1\/chat\/completions$/)
    const request=JSON.parse(options.body)
    assert.equal(request.messages[1].content[0].type,'input_audio')
    return Response.json({choices:[{message:{content:JSON.stringify({heard:noSpeech?'':heardPhrase,intent:'help'})}}]})
  }
  try{
    const prep=await request({action:'prepare-live',...setup})
    assert.equal(prep.status,200)
    assert.equal(prep.greetingAudio,undefined)
    assert.equal(prep.farewellAudio,undefined)
    assert.equal(docs.get('lunaInventory/player').contacts.AID_019,3)
    const first=await request({action:'start',live:true,nonce:prep.nonce,...setup})
    assert.equal(first.status,200)
    assert.equal(first.live,true)
    assert.equal(docs.get('lunaInventory/player').contacts.AID_019,2)
    const pcm=Buffer.alloc(3600)
    pcm.write('RIFF',0);pcm.writeUInt32LE(pcm.length-8,4);pcm.write('WAVEfmt ',8);pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);pcm.writeUInt32LE(16000,24);pcm.writeUInt16LE(16,34);pcm.write('data',36);pcm.writeUInt32LE(pcm.length-44,40)
    const audio=await request({action:'live-turn',callId:first.callId,audio:pcm.toString('base64')})
    assert.equal(audio.status,200);assert.equal(audio.heard,'Qual é a resposta?');assert.match(audio.text,/^Sugestão do jogo: opção A/)
    assert.equal(audio.audio,undefined);assert.equal(audio.archiveClip,'letra-a')
    noSpeech=true
    const unclear=await request({action:'live-turn',callId:first.callId,audio:pcm.toString('base64')})
    assert.equal(unclear.status,200);assert.equal(unclear.heard,'');assert.equal(unclear.archiveClip,'nao-sei-dizer')
    assert.match(unclear.text,/Podes repetir/);assert.equal(unclear.turnsLeft,audio.turnsLeft)
    assert.equal(unclear.finished,false);assert.equal(unclear.audio,undefined)
    noSpeech=false
    const explain=await request({action:'live-turn',callId:first.callId,text:'Porque essa opção?'})
    assert.match(explain.text,/Lisboa é a capital/)
    assert.equal(explain.audio,undefined);assert.equal(explain.archiveClip,'nao-sei-dizer')
    heardPhrase='Achas que vou ganhar?'
    const joke=await request({action:'live-turn',callId:first.callId,audio:pcm.toString('base64')})
    assert.equal(joke.archiveClip,'o-futuro-o-dira');assert.equal(joke.audio,undefined)
    const bye=await request({action:'live-turn',callId:first.callId,text:'Até logo'})
    assert.equal(bye.finished,true)
    assert.equal(bye.audio,undefined);assert.equal(bye.archiveClip,'so-para-terminar')
    assert.equal(mockCalls,4)
  }finally{global.fetch=originalFetch}
  console.log('Passou: preparação, voz do jogador transcrita, nenhuma fala sintetizada, pista e despedida, uma única ajuda descontada.')
}
run().catch(e=>{console.error(e);process.exitCode=1})
