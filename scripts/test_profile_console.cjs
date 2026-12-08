const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const ts = require('typescript')
function loadModule(path, mocks, globals={}) {
  const output = ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname, '..', path),'utf8'),{ compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022} }).outputText
  const mod={exports:{}}
  vm.runInNewContext(output,{exports:mod.exports,module:mod,require:id=>{if (!(id in mocks)) throw Error('Missing mock '+id); return mocks[id]},...globals})
  return mod.exports
}
async function testIdentity(){
  const photo='https://acordaportugal.pt/api/avatar/photo/uid?v=111111111111111111111111'
  const original={displayName:'Old name',name:'Old name',photoURL:photo,avatarId:'starter',district:'Vila Real',city:'Chaves',xp:266680,level:11,coins:999890295,inventory:{avatars:['starter','owned']},equipped:{avatar:photo,avatarId:'starter',frameId:'owned-frame'}}
  let records={'users/uid':original,'publicProfiles/uid':{uid:'uid',xp:266680,photoURL:photo,equipped:{frameId:'owned-frame'}},'publicPresence/uid':{userId:'uid',online:true,lastSeen:999}}
  let writes=[]
  const auth={currentUser:{uid:'uid',displayName:'Auth Name'}}
  const mocks={
    'firebase/firestore':{doc:(_,col,id)=>col+'/'+id,serverTimestamp:()=> 'SERVER_TIME',runTransaction:async(_,action)=>{
      const staged=[]
      const result=await action({get:async ref=>({exists:()=>Boolean(records[ref]),data:()=>records[ref]}),set:(ref,fields,options)=>staged.push({ref,fields,options})})
      writes=staged
      return result
    }},
    '@/lib/firebase':{db:{},auth},
    '@/lib/avatars':{getAvatarById:(id='starter')=>({id,image:'/avatars/'+id+'.webp'}),isValidAvatarId:id=>['starter','starter2','owned','locked'].includes(id),isFreeAvatar:id=>['starter','starter2'].includes(id)},
    '@/lib/economy-helpers':{extractUserEquipped:data=>({avatarId:data.avatarId,avatarImage:data.photoURL}),extractUserInventory:data=>data.inventory,extractUserLevel:data=>data.level,extractUserXp:data=>data.xp},
    '@/data/constants':{STARTER_AVATAR_ID:'starter'}
  }
  const {validatePlayerName,savePlayerIdentity}=loadModule('lib/profile-identity.ts',mocks)
  assert.equal(validatePlayerName('   Riky  Moreira  '),'Riky Moreira')
  for(const name of ['', 'x'.repeat(25), 'test@example.com'])assert.throws(()=>validatePlayerName(name))
  const saved=await savePlayerIdentity({uid:'uid',displayName:'Novo Nome'})
  assert.equal(saved.photoURL,'/avatars/starter.webp')
  assert.equal(saved.displayName,'Novo Nome')
  assert.equal(writes.length,3)
  const privateFields=writes.find(w=>w.ref==='users/uid').fields
  assert.equal(privateFields.displayName,'Novo Nome')
  for (const key of ['xp','coins','district','city','inventory','districtLocked'])assert(!(key in privateFields),key)
  assert.equal(privateFields.photoURL,'/avatars/starter.webp')
  assert.equal(privateFields.equipped.avatarId,'starter')
  assert(!('frameId' in privateFields.equipped))
  assert.equal(writes.find(w=>w.ref==='publicProfiles/uid').fields.photoURL,'/avatars/starter.webp')
  assert.equal(writes.find(w=>w.ref==='publicPresence/uid').fields.photoURL,'/avatars/starter.webp')
  assert.equal(writes.find(w=>w.ref==='publicPresence/uid').fields.displayName,'Novo Nome')
  assert(writes.every(w=>w.options.merge===true))
  const selected=await savePlayerIdentity({uid:'uid',avatarId:'owned'})
  assert.equal(selected.photoURL,'/avatars/owned.webp')
  const newFields=writes.find(w=>w.ref==='users/uid').fields
  assert.equal(newFields.equipped.avatarId,'owned')
  assert(!('frameId' in newFields.equipped))
  assert(!('inventory' in newFields))
  const free=await savePlayerIdentity({uid:'uid',avatarId:'starter2'})
  assert.equal(free.photoURL,'/avatars/starter2.webp')
  const previousWrites=writes
  await assert.rejects(savePlayerIdentity({uid:'uid',avatarId:'locked'}),/não pertence/)
  assert.equal(writes,previousWrites)
  await assert.rejects(savePlayerIdentity({uid:'other',avatarId:'starter'}),/Sessão expirada/)
  delete records['publicProfiles/uid'];delete records['publicPresence/uid']
  await savePlayerIdentity({uid:'uid',displayName:'Novo Nome'})
  assert.equal(writes.length,2)
  assert.equal(writes[1].fields.xp,266680)
  assert.equal(writes[1].fields.district,'Vila Real')
  assert(!('email' in writes[1].fields))
  console.log('PASS profile: validated names, private/public/presence atomic writes, no progression/territory overwrite, personal photo migration, free and owned-only avatars.')
}
function testPreferences(){
  const window=new EventTarget()
  const values=new Map()
  window.localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}
  const prefs=loadModule('lib/game-preferences.ts',{}, {window,Event})
  assert(prefs.getGamePreference('sfx'))
  assert(!prefs.getGamePreference('reducedMotion'))
  let eventCount=0;window.addEventListener(prefs.GAME_PREFERENCES_EVENT,()=>eventCount++)
  assert(prefs.setGamePreference('sfx',false))
  assert(prefs.setGamePreference('voices',false))
  assert(prefs.setGamePreference('haptics',false))
  assert(prefs.setGamePreference('reducedMotion',true))
  assert.equal(eventCount,4)
  assert(!prefs.getGamePreference('sfx'))
  assert(prefs.getGamePreference('reducedMotion'))
  let ctxCalls=0, voiceCalls=0, vibrateCalls=0
  window.AudioContext=class{ constructor(){ctxCalls++} }
  window.speechSynthesis={cancel(){},getVoices(){return []},speak(){voiceCalls++}}
  const navigator={vibrate(){vibrateCalls++;return true}}
  const engine=loadModule('lib/sound-engine.ts',{'@/lib/game-preferences':prefs},{window,localStorage:window.localStorage,navigator,SpeechSynthesisUtterance:class{},setTimeout,console})
  engine.playDefaultCorrect();engine.playEmoteSound('test');engine.speakPortuguese('test');engine.triggerSoundpackAudio('default','correct')
  assert.equal(ctxCalls,0);assert.equal(voiceCalls,0);assert.equal(vibrateCalls,0)
  prefs.setGamePreference('voices',true);prefs.setGamePreference('haptics',true)
  engine.speakPortuguese('Teste');engine.triggerSoundpackAudio('default','correct')
  assert.equal(voiceCalls,1);assert.equal(vibrateCalls,1)
  console.log('PASS settings: persistent switches, change event, SFX and voice suppression, quiz haptic gating, reduced-motion preference.')
}
(async()=>{await testIdentity();testPreferences()})().catch(err=>{console.error(err);process.exit(1)})
