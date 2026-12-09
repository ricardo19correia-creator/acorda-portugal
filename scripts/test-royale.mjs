import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
const source=readFileSync(new URL('../lib/royale-core.ts',import.meta.url),'utf8')
const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText
const {advanceRoyale,answerRoyale,royaleView,weeklySchedule,activePlayers,readyToAdvance}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'))
const start=1_800_000_000_000
function room(count,mode='20'){
  return {id:'test',mode,capacity:mode==='20'?20:50,state:'waiting',createdAt:start,startAt:start+120000,expiresAt:start+300000,deadline:0,roundStartedAt:0,round:0,players:Array.from({length:count},(_,i)=>({uid:'p'+i,name:'Jogador '+i,district:'Porto',seed:i,status:'active',answers:[]})),questions:Array.from({length:8},(_,i)=>({id:'q'+i,question:'Questão '+i,options:['A','B','C','D'],category:'teste',correct:0,explanation:'A'})),winner:null,initialCount:0,rewarded:false,reason:null}
}
for(const count of [4,20,50]){
  const r=room(count,count===50?'50':'20')
  let now=start+120000
  assert.equal(advanceRoyale(r,now),true)
  assert.equal(r.state,'playing')
  assert.equal(r.initialCount,count)
  assert.equal(royaleView(r,'p0',now).question.correct,undefined)
  assert.equal(royaleView(r,'p0',now).reveal,null)
  while(r.state!=='finished'){
    const active=activePlayers(r)
    active.forEach((p,i)=>assert.equal(answerRoyale(r,p.uid,r.round,0,now+100+i),true))
    assert.equal(answerRoyale(r,active[0].uid,r.round,0,now+200),false)
    assert.equal(advanceRoyale(r,now+500),true)
    assert.equal(r.state,'reveal')
    assert.equal(activePlayers(r).length,Math.ceil(active.length/2))
    assert.equal(royaleView(r,'p0',now).reveal.correct,0)
    now=r.deadline
    assert.equal(advanceRoyale(r,now),true)
    if(r.state==='playing')assert.equal(royaleView(r,'p0',now).reveal,null)
  }
  assert.equal(r.winner,'p0')
  assert.equal(activePlayers(r).length,1)
}
const short=room(3);assert.equal(advanceRoyale(short,short.expiresAt),true);assert.equal(short.state,'cancelled')
const weekly=room(50,'weekly');assert.equal(readyToAdvance(weekly,start+1000),false)
const deadline=room(4);advanceRoyale(deadline,start+120000);assert.equal(answerRoyale(deadline,'p0',0,0,deadline.deadline),false);advanceRoyale(deadline,deadline.deadline);assert.equal(deadline.players.every(p=>p.answers[0].choice===-1),true)
const winter=weeklySchedule(Date.parse('2026-12-13T18:00:00Z'));assert.equal(new Date(winter.startAt).toISOString(),'2026-12-13T20:00:00.000Z')
const summer=weeklySchedule(Date.parse('2026-07-12T18:00:00Z'));assert.equal(new Date(summer.startAt).toISOString(),'2026-07-12T19:00:00.000Z')
assert.equal(new Date(weeklySchedule(Date.parse('2026-12-13T20:31:00Z')).startAt).toISOString(),'2026-12-20T20:00:00.000Z')
console.log('Royale: elimination 4/20/50, duplicate and late answers, answer-key protection and Lisbon DST verified')
