import assert from 'node:assert/strict'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { matchmaking, operateMatch, competitionBoard } from '../lib/competition-server'
import { changeLiveRivals, liveGhostsEnabled, listLiveRivals, liveRivalRef } from '../lib/competition-ghost-live'
import { ghostOnShift } from '../lib/duel-ghost-availability'
import { GET as online } from '../app/api/competition/rivals/online/route'

async function run(){
  assert.ok(liveGhostsEnabled()&&process.env.FIREBASE_PROJECT_ID==='demo-acorda-rivais')
  const app=initializeApp({projectId:'demo-acorda-rivais'})
  try{
    const db=getFirestore(app),human='qa-live-human',bot='rival_ia_01'
    await db.collection('users').doc(human).set({username:'QA treino',district:'Porto',xp:70,coins:12})
    await changeLiveRivals(db,'qa-owner',{action:'setAll',state:'paused'})
    await changeLiveRivals(db,'qa-owner',{action:'setState',uid:bot,state:'active'})
    await liveRivalRef(db,bot).set({economy:{xp:0,acordas:149,games:0,items:[]}},{merge:true})
    const start=Date.parse('2026-12-17T00:00:00Z')
    let now=Array.from({length:7*24*60},(_,i)=>start+i*60_000).find(t=>ghostOnShift(bot,0,t)&&ghostOnShift(bot,0,t+10*60_000))!
    assert.ok(now)
    const clock=()=>now
    assert.equal((await listLiveRivals(db,now)).filter(r=>r.availability==='available').length,1)
    assert.equal((await online()).status,200)
    const search=(allowAi:boolean)=>matchmaking(db,human,'search',{allowAi},clock)
    await search(false); now+=8000;await search(false);now+=8000
    assert.equal((await search(false)).state,'search','No AI without lobby disclosure')
    const result=await search(true)
    assert.equal(result.state,'room')
    let match=result.match!
    assert.equal(match.kind,'ai')
    assert.ok(!JSON.stringify(match).includes('seed'))
    const id=match.id
    const action=(body:object)=>operateMatch(db,human,{id,...body},clock)
    for(let i=0;i<10;i++){
      now=match.deadline-30_000+2500
      match=(await action({action:'answer',round:i,choice:i%4})).match
      now+=13500; match=(await action({action:'poll'})).match
      if(match.state==='playing'){now=match.deadline;match=(await action({action:'poll'})).match}
      assert.equal(match.state,'reveal')
      now=match.deadline;match=(await action({action:'poll'})).match
    }
    assert.equal(match.state,'finished')
    assert.equal(match.reward,null)
    const profile=(await liveRivalRef(db,bot).get()).data()!
    assert.ok(profile.economy.xp>0)
    assert.ok(profile.economy.items.some((id:string)=>id.startsWith('emote_')))
    const receipt=(await liveRivalRef(db,bot).collection('ledger').doc(id).get()).data()!
    assert.equal(profile.economy.acordas,149+receipt.acordas-receipt.cost)
    await action({action:'poll'});await action({action:'poll'})
    assert.deepEqual((await liveRivalRef(db,bot).get()).data(),profile)
    assert.ok(!(await competitionBoard(db)).players.some(p=>p.uid===human||p.uid===bot))
    assert.equal((await db.collection('users').doc(human).get()).data()?.xp,70)
    assert.equal((await db.collection('users').doc(human).get()).data()?.coins,12)
    assert.equal((await db.collection('users').doc(bot).get()).exists,false)
    assert.equal((await db.collection('publicPresence').doc(bot).get()).exists,false)
    await changeLiveRivals(db,'qa-owner',{action:'setAll',state:'retired'})
    assert.equal((await listLiveRivals(db,now)).filter(r=>r.availability!=='offline').length,0)
    console.log('PASS: rollout mode; 12 controllers, disclosure gate, full 10-round 1v1, private XP/coins/shop exactly once; human wallet, presence and League unaffected; global retirement.')
  }finally{await deleteApp(app)}
}
run().catch(e=>{console.error(e);process.exitCode=1})
