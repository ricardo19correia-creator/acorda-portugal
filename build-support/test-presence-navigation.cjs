const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),vm=require('node:vm')
const read=p=>fs.readFileSync(p,'utf8')
function compile(src){return ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText}
async function main(){
 const core={exports:{}}
 new Function('module','exports',compile(read('lib/presence-core.ts')))(core,core.exports)
 let requests=0,now=1700000000000,fail=false,players=[{userId:'real',sessionId:'lease',displayName:'Real',district:'Porto',online:true,isOnline:true,lastSeen:now,expiresAt:now+45000}]
 const events=new Map(),timeouts=new Map(),intervals=new Map();let seq=0
 const win={addEventListener:(k,fn)=>events.set(k,fn),removeEventListener:k=>events.delete(k)}
 const doc={visibilityState:'visible',addEventListener(){},removeEventListener(){}}
 const mod={exports:{}}
 const sandbox={module:mod,exports:mod.exports,require:id=>id==='@/lib/presence-core'?core.exports:id==='@/lib/firebase'?{auth:{}}:{getVerifiedSessionId:()=>null},window:win,document:doc,performance:{now:()=>now},Date:class extends Date{static now(){return now}},AbortController,fetch:async()=>{requests++;return {ok:!fail,json:async()=>({serverNow:now,players})}},setInterval:fn=>{const id=++seq;intervals.set(id,fn);return id},clearInterval:id=>intervals.delete(id),setTimeout:fn=>{const id=++seq;timeouts.set(id,fn);return id},clearTimeout:id=>timeouts.delete(id)}
 vm.runInNewContext(compile(read('lib/real-presence.ts')),sandbox)
 const manager=mod.exports.presenceManager
 const flush=()=>new Promise(resolve=>setImmediate(resolve))
 const root=manager.subscribe(()=>{},'real')
 await flush()
 assert.equal(manager.getState().humanOnline,1)
 assert.equal(manager.getState().loading,false)
 assert.equal(requests,1)
 for(let i=0;i<12;i++){
  const unmount=manager.subscribe(state=>{assert.equal(state.humanOnline,1);assert.equal(state.loading,false)},'real')
  unmount()
 }
 assert.equal(requests,1,'Internal routes must not restart network polling')
 assert.equal(intervals.size,2)
 root()
 const next=manager.subscribe(()=>{},'real')
 assert.equal(manager.getState().humanOnline,1,'Brief gap between page consumers retains verified snapshot')
 assert.equal(requests,1)
 now+=46000
 assert.equal(manager.getState().humanOnline,0,'Expired presence cannot survive navigation')
 players=[{...players[0],lastSeen:now,expiresAt:now+45000}]
 await manager.refresh()
 assert.equal(manager.getState().humanOnline,1)
 manager.suppress('real','lease')
 assert.equal(manager.getState().humanOnline,0,'Explicit session invalidation remains immediate')
 fail=true
 await manager.refresh()
 assert.equal(manager.getState().unavailable,true,'Network failure remains honest')
 next();manager.stop()
 assert.equal(intervals.size,0)
 assert.match(read('app/layout.tsx'),/<LivePresenceRoot\s*\/>/)
 assert.match(read('components/auth-provider.tsx'),/\[getPathActivity, getActiveGameId\]/)
 assert.match(read('app/rankings/page.tsx'),/useState<Board\|null>\(\(\)=>recentBoard\(\)\)/)
 console.log('PASS: presence survives route remounts without restarting polls; expiry, invalidation and network errors remain correct; ranking uses bounded navigation cache.')
}
main().catch(e=>{console.error(e);process.exit(1)})
