import { ghostOnShift, GHOST_POOL_SIZE, GHOST_COOLDOWN_MS, canJoinGhost } from '../lib/duel-ghost-availability'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { competitionBoard, matchmaking, operateMatch } from '../lib/competition-server'
import { changeStagedGhost, ghostsEnabled, GHOST_TEST_PROJECT, listStagedGhosts, publiclyOnlineRivals } from '../lib/competition-ghost-staging'

async function run() {
  assert.ok(ghostsEnabled(), 'Refuses to run unless the loopback emulator and demo project are explicitly selected')
  const app = initializeApp({projectId:GHOST_TEST_PROJECT}, 'ghost-proof')
  try {
    const db = getFirestore(app)
    const suffix=randomBytes(4).toString('hex')
    const user='tester-'+suffix,other='other-'+suffix
    await Promise.all([db.collection('users').doc(user).set({username:'QA Azul',xp:0,coins:0,district:'Porto'}),
      db.collection('users').doc(other).set({username:'QA Verde',xp:0,coins:0,district:'Vila Real'})])
    const created=await changeStagedGhost(db,'owner-fixture',{action:'create',name:'Lince '+suffix,district:'Porto',skill:'normal'})
    assert.equal(created.state,'paused')
    const rival=created.identity.uid
    const slot=created.slot ?? 0
    const base=Date.parse('2026-12-17T00:00:00Z'); let now=base
    const timeOn=Array.from({length:7*24*60},(_,i)=>base+i*60_000).find(t=>
      ghostOnShift(rival,slot,t)&&ghostOnShift(rival,slot,t+10*60_000))
    assert.ok(timeOn)
    now=timeOn
    assert.ok(!ghostOnShift(rival,slot,base))
    assert.ok(!canJoinGhost({uid:rival,slot,state:'active',finishedAt:now-1000},now))
    assert.ok(canJoinGhost({uid:rival,slot,state:'active',finishedAt:now-GHOST_COOLDOWN_MS},now))
    assert.ok(!canJoinGhost({uid:rival,slot,state:'active',roomActive:true},now))
    const clock=()=>now
    const search=(uid:string)=>matchmaking(db,uid,'search',{},clock)
    const cancel=(uid:string)=>matchmaking(db,uid,'cancel',{},clock)
    const play=(body:object)=>operateMatch(db,user,body,clock)
    assert.equal((await search(user)).state,'search')
    now+=9000; await search(user)
    now+=7500
    assert.equal((await search(user)).state,'search','Paused rival is not used')
    await changeStagedGhost(db,'owner-fixture',{action:'setState',uid:rival,state:'active'})
    assert.deepEqual(await publiclyOnlineRivals(db,now),[{name:'Lince '+suffix,district:'Porto',status:'available'}])
    assert.deepEqual(await publiclyOnlineRivals(db,base),[])
    const human=await search(other)
    assert.equal(human.state,'room')
    if(human.state!=='room'||!human.match)throw new Error('Expected real-player match')
    assert.ok(human.match.players.some(p=>p.uid===user))
    assert.ok(human.match.players.every(p=>p.uid!==rival))
    await play({id:human.match.id,action:'surrender'})
    assert.equal((await search(user)).state,'search')
    now+=8000; await search(user)
    await cancel(user)
    now+=8000
    assert.equal((await search(user)).state,'search','Cancel clears fallback timer')
    now+=8000; await search(user)
    now+=8000
    const tries=await Promise.all([search(user),search(user)])
    const matched=tries[0]
    assert.equal(matched.state,'room')
    if(matched.state!=='room'||!matched.match)throw new Error('Expected rival match')
    assert.equal(tries[1].match?.id,matched.match.id,'Concurrent polling reserves one match')
    const id=matched.match.id
    assert.ok(matched.match.players.some(p=>p.uid===rival))
    assert.ok(!JSON.stringify(matched.match).includes('seed'))
    assert.deepEqual(await publiclyOnlineRivals(db,now),[{name:'Lince '+suffix,district:'Porto',status:'playing'}])
    const assigned=await db.collection('competitionGhostAssignments').doc(id).get()
    assert.equal(assigned.data()?.ghost.identity.uid,rival)
    await changeStagedGhost(db,'owner-fixture',{action:'setState',uid:rival,state:'paused'})

    assert.deepEqual(await publiclyOnlineRivals(db,now),[{name:'Lince '+suffix,district:'Porto',status:'playing'}])
    let view=matched.match
    for(let i=0;i<10;i++){
      assert.equal(view.round,i)
      assert.ok(view.question && !('correct' in view.question))
      now=view.deadline-30_000+2500
      view=(await play({id,action:'answer',choice:i%4,round:i})).match
      now+=13500
      view=(await play({id,action:'poll'})).match
      if(view.state==='playing'){now=view.deadline;view=(await play({id,action:'poll'})).match}
      assert.equal(view.state,'reveal')
      now=view.deadline
      view=(await play({id,action:'poll'})).match
    }
    assert.equal(view.state,'finished')
    assert.ok(view.reward && view.reward.xp>0 && view.reward.coins>0)
    const snapshot=async()=>Promise.all([user,rival].map(async uid=>{
      const profile=db.collection('users').doc(uid)
      const [u,p,ledger]=await Promise.all([profile.get(),db.collection('publicProfiles').doc(uid).get(),profile.collection('xp_transactions').doc('comp_'+id).get()])
      return {xp:u.data()?.xp,publicXp:p.data()?.xp,receipt:ledger.data()?.amount,coins:u.data()?.coins}
    }))
    const before=await snapshot()
    for(const entry of before){assert.ok(entry.xp>0);assert.equal(entry.publicXp,entry.xp);assert.equal(entry.receipt,entry.xp);assert.ok(entry.coins>0)}
    await Promise.all([play({id,action:'poll'}),play({id,action:'poll'})])
    assert.deepEqual(await snapshot(),before,'Repeated settlement must not duplicate XP or balance')
    assert.ok((await competitionBoard(db)).players.some(p=>p.uid===rival&&p.games===1))
    await changeStagedGhost(db,'owner-fixture',{action:'setState',uid:rival,state:'retired'})
    assert.deepEqual(await publiclyOnlineRivals(db,now),[])
    assert.ok(!(await competitionBoard(db)).players.some(p=>p.uid===rival))
    assert.deepEqual(await snapshot(),before)
    assert.ok((await db.collection('competitionProfiles').doc(user).collection('history').doc(id).get()).exists)
    assert.ok((await listStagedGhosts(db)).some(r=>r.identity.uid===rival&&r.state==='retired'))
    const audit=await db.collection('competitionGhostAudit').where('target','==',rival).get()
    assert.equal(audit.size,4)
    await Promise.all([changeStagedGhost(db,'owner-fixture',{ action:'seedRoster' }),changeStagedGhost(db,'owner-fixture',{action:'seedRoster'})])
    const roster=await listStagedGhosts(db,base)
    assert.equal(roster.length,GHOST_POOL_SIZE)
    assert.equal(roster.filter(r=>r.availability==='offline').length,GHOST_POOL_SIZE)
    await assert.rejects(changeStagedGhost(db,'owner-fixture',{action:'create',name:'Rival a mais',district:'Porto',skill:'easy'}),/Limite de 12/)
    assert.ok(!roster.some(r=>r.availability==='available'),'No staged rival is online at midnight')
    assert.ok(!(await db.collection('publicPresence').doc(rival).get()).exists)
    console.log('PASS: Firestore demo, human priority, cancel, concurrent fallback, 10 rounds, XP/coins once, ranked entry, pause and retirement, preserved history, private registry, 12-rival cap, public display available/in-duel only and no human presence')
  }finally{await deleteApp(app)}
}
run().catch(error=>{console.error(error);process.exitCode=1})
