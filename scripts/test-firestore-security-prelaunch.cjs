/* Run ONLY against a demo Firestore emulator; never production. */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing')
const { doc, setDoc, updateDoc, getDoc, deleteDoc, collection, getDocs, query, where } = require('firebase/firestore')
const projectId = 'demo-acorda-security'
const avatars = Array.from({length:8},(_,i)=>'avatar_'+String(i+1).padStart(2,'0'))
const identity = uid => ({email:uid+'@example.invalid',email_verified:true,firebase:{sign_in_provider:'google.com'}})
const starter = uid => ({
  uid,displayName:uid,name:uid,email:uid+'@example.invalid',photoURL:'starter',avatar:'starter',avatarId:'avatar_01',equippedAvatar:'avatar_01',
  district:'',districtLocked:false,level:1,xp:0,coins:50,acordas:50,euros:50,moedas:50,title:'Noviço da Nação',equippedTitle:'Noviço da Nação',
  equippedTitleId:'tit_novico',equippedFrame:'default',unlockedFrames:['default'],unlockedAvatars:avatars,unlockedAchievements:[],claimedAchievements:{},
  badges:['novico'],inventory:{avatars,arenas:['arena_1'],titles:['tit_novico'],taunts:['pack_basico'],frames:['default'],utilities:{fiftyFifty:0,freezeTime:0,publicVote:0}},
  equipped:{avatar:'starter',avatarId:'avatar_01',title:'tit_novico',titleId:'tit_novico',titleName:'Noviço da Nação',arena:'arena_1',frameId:'default'},
  consumables:{help5050:0,freezeTime:0,publicVote:0},
})
const player = uid => ({uid,score:0,correctCount:0,answers:[],finished:false,currentQuestionIndex:0,questionStartedAt:0,questionDeadline:0})
async function main(){
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST,'An emulator is mandatory')
  const env = await initializeTestEnvironment({projectId,firestore:{rules:fs.readFileSync('firestore.rules','utf8')}})
  try {
    await env.clearFirestore()
    const alice=env.authenticatedContext('alice',identity('alice')).firestore()
    const bob=env.authenticatedContext('bob',identity('bob')).firestore()
    const carol=env.authenticatedContext('carol',identity('carol')).firestore()
    const guest=env.unauthenticatedContext().firestore()
    const a=doc(alice,'users','alice')
    await assertFails(setDoc(a,{...starter('alice'),acordas:999999}))
    await assertSucceeds(setDoc(a,starter('alice')))
    await assertSucceeds(setDoc(doc(bob,'users','bob'),starter('bob')))
    await assertFails(getDoc(doc(bob,'users','alice')))
    await assertSucceeds(updateDoc(a,{displayName:'Alice'}))
    for (const patch of [{coins:1000},{acordas:1000},{wallet:{balance:1000}},{xp:500},{inventory:{AID_002:9}},{powerUps:{freezeTime:9}},{banned:false},{dailyVault:{}},{vipEntitlements:['premium']},{stats:{wins:999}}]) await assertFails(updateDoc(a,patch))
    await assertFails(deleteDoc(a))
    await assertSucceeds(updateDoc(a,{district:'Vila Real',representedDistrict:'Vila Real',districtLocked:true,city:'Vila Real',representedCity:'Vila Real',cityLocked:true}))
    await assertFails(updateDoc(a,{district:'Lisboa',districtLocked:false}))
    await assertFails(setDoc(doc(alice,'users','alice','aid_inventory','AID_002'),{quantity:999}))
    await assertFails(setDoc(doc(alice,'users','alice','transactions','fake'),{amount:999}))
    await assertFails(setDoc(doc(alice,'transactions','fake'),{userId:'alice',amount:999}))
    await assertFails(setDoc(doc(guest,'reports','spam'),{message:'spam'}))
    await assertFails(setDoc(doc(alice,'feedback','fake'),{userId:'alice',status:'NEW',priority:'MEDIUM'}))
    await assertFails(setDoc(doc(alice,'securityRateLimits','fake'),{count:0}))
    const pub=doc(alice,'publicProfiles','alice')
    await assertSucceeds(setDoc(pub,{uid:'alice',displayName:'Alice',district:'Vila Real',city:'Vila Real',xp:0,level:1}))
    await assertFails(updateDoc(pub,{xp:1000}))
    await assertFails(updateDoc(pub,{districtPoints:100000}))
    await assertFails(updateDoc(pub,{district:'Lisboa'}))
    await env.withSecurityRulesDisabled(async context=>{
      const db=context.firestore()
      await setDoc(doc(db,'transactions','real'),{userId:'alice',amount:10})
      await setDoc(doc(db,'googlePlayPurchases','real'),{userId:'alice',purchaseToken:'private'})
    })
    await assertSucceeds(getDoc(doc(alice,'transactions','real')))
    await assertFails(getDoc(doc(bob,'transactions','real')))
    await assertFails(getDoc(doc(alice,'googlePlayPurchases','real')))
    await assertSucceeds(setDoc(doc(alice,'duelQueue','alice'),{uid:'alice'}))
    await assertFails(setDoc(doc(bob,'duelQueue','alice'),{uid:'bob'}))
    const room=doc(alice,'duels','room')
    const waiting={id:'room',code:'TEST',status:'waiting',playerUids:['alice'],playerA:player('alice'),playerB:null,questions:[{id:'q1'}],roundIndex:0,rewardsClaimed:{}}
    await assertSucceeds(setDoc(room,waiting))
    await assertSucceeds(getDocs(query(collection(bob,'duels'),where('status','==','waiting'))))
    await assertFails(deleteDoc(doc(bob,'duels','room')))
    await assertFails(updateDoc(doc(carol,'duels','room'),{status:'finished'}))
    await assertSucceeds(updateDoc(doc(bob,'duels','room'),{playerB:player('bob'),playerUids:['alice','bob'],status:'matched',roundIndex:0,startedAt:1,'playerA.questionStartedAt':1,'playerA.questionDeadline':1000}))
    await assertFails(getDoc(doc(carol,'duels','room')))
    await assertFails(updateDoc(doc(carol,'duels','room'),{status:'finished'}))
    await assertFails(updateDoc(room,{playerUids:['alice','carol']}))
    await assertFails(updateDoc(room,{questions:[{id:'forged'}]}))
    await assertSucceeds(updateDoc(room,{lastHeartbeat:123}))
    console.log('Firestore security regression checks PASSED')
  } finally {await env.cleanup()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
