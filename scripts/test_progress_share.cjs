const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const ts=require('typescript')
const Module=require('node:module')
const cache=new Map()
const mockAdmin={}
let mockBoard
const load=(file)=>{
  file=path.resolve(file)
  if(cache.has(file))return cache.get(file)
  const m=new Module(file,module)
  m.filename=file;m.paths=module.paths
  const baseRequire=m.require.bind(m)
  m.require=(id)=>{
    if(id==='server-only')return {}
    if(id==='@/lib/exclusive-session')return {verifyPlayerSession:async(req,token)=>mockAdmin.getAdminAuth().verifyIdToken(token || req.headers.get('authorization')?.replace(/^Bearer /i,'')).catch(()=>null)}
    if(id==='@/lib/firebase-admin'||id==='./firebase-admin')return mockAdmin
    if(id==='@/lib/rankings')return {mapDocToRankingPlayer:(uid,data)=>({...data,uid})}
    if(id==='next/server')return {
      NextRequest:Request,
      NextResponse:{json:(data,init)=>new Response(JSON.stringify(data),{...init,headers:{'Content-Type':'application/json',...init?.headers}})}
    }
    if(id==='../rankings/route')return {GET:async()=>new Response(JSON.stringify(mockBoard))}
    if(id.startsWith('@/'))return load(path.resolve(id.slice(2)+'.ts'))
    if(id.startsWith('.'))return load(path.resolve(path.dirname(file),id+'.ts'))
    return baseRequire(id)
  }
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file)
  cache.set(file,m.exports)
  return m.exports
}
process.env.PROGRESS_SHARE_SECRET='local-test-secret-only-not-production'
const {buildProgressShare,shareCaption,shareLinks,decodeProgressShare,browserShareUrl,SHARE_URL}=load('lib/progress-share.ts')
const {signProgressShare,verifyProgressShare}=load('lib/progress-share-token.ts')
const alice={uid:'alice',displayName:'Ana & João',district:'Vila Real',xp:267400,level:11,wins1v1:4,gamesPlayed:56,rating:1000,accuracyRate:90}
const bob={...alice,uid:'bob',displayName:'Bob',xp:2500,wins1v1:6}
const board={players:[alice,bob],partial:false}
const date=new Date('2026-12-06T00:01:00Z')
const progress=buildProgressShare(alice,board,date)
assert.equal(progress.national,1)
assert.equal(progress.regional,1)
assert.equal(progress.duels,2)
assert.equal(progress.xp,267400)
assert.equal(buildProgressShare(alice,{...board,partial:true}).national,undefined)
assert.equal(buildProgressShare({...alice,xp:267500},board).national,undefined)
assert.equal(buildProgressShare({...alice,district:'Porto'},board).regional,undefined)
assert.equal(buildProgressShare({...alice,rating:2000},board).duels,undefined)
assert.ok(shareCaption(progress).includes('267'))
assert.ok(shareCaption(progress).includes('1.º'))
assert.ok(!shareCaption(progress).includes('#'))
assert.ok(!shareCaption(progress,true).includes('O meu'))
const token=signProgressShare(progress)
assert.deepEqual(verifyProgressShare(token),progress)
assert.equal(verifyProgressShare(token.replace(/^./,token[0]==='a'?'b':'a')),null)
assert.equal(verifyProgressShare(token+'garbage'),null)
const [payload,sig]=token.split('.')
const changed={...JSON.parse(Buffer.from(payload,'base64url')),xp:999999999}
assert.equal(verifyProgressShare(Buffer.from(JSON.stringify(changed)).toString('base64url')+'.'+sig),null)
assert.equal(decodeProgressShare('%AB'),undefined)
const shareUrl='https://acordaportugal.pt/progresso/'+token
for(const link of shareLinks(progress,shareUrl)){
  const url=new URL(link.url)
  assert.ok(decodeURIComponent(link.url).includes(shareUrl),link.name)
  assert.ok(url.protocol==='https:'||url.protocol==='mailto:')
}
assert.equal(browserShareUrl(shareUrl),shareUrl+'#partilhar')
assert.equal(browserShareUrl(SHARE_URL),'https://acordaportugal.pt/partilhar')
assert.ok(!Buffer.from(payload,'base64url').toString().includes('alice'))
assert.ok(!Buffer.from(payload,'base64url').toString().includes('email'))
mockAdmin.getAdminAuth=()=>({verifyIdToken:async token=>{if(token==='valid')return {uid:'alice'};throw new Error('Invalid')}})
mockAdmin.getAdminFirestore=()=>({collection:name=>({doc:uid=>({get:async()=>({exists:name==='users'&&uid==='alice',data:()=>({...alice,email:'private@example.com',coins:9999999})})})})})
mockBoard={success:true,...board}
const {POST}=load('app/api/progress-share/route.ts')
;(async()=>{
  assert.equal((await POST(new Request('https://acordaportugal.pt/api/progress-share',{method:'POST'}))).status,401)
  const req=new Request('https://acordaportugal.pt/api/progress-share',{method:'POST',headers:{Authorization:'Bearer valid'},body:JSON.stringify({uid:'bob',xp:999999999})})
  const res=await POST(req)
  assert.equal(res.status,200)
  const data=await res.json()
  assert.equal(data.progress.xp,267400)
  assert.equal(data.progress.name,alice.displayName)
  assert.equal(data.progress.national,1)
  assert.equal(data.progress.duels,2)
  assert.equal(verifyProgressShare(data.shareUrl.split('/').pop()).xp,267400)
  assert.ok(!JSON.stringify(data).includes('private@example.com'))
  assert.ok(!JSON.stringify(data).includes('999999999'))
  console.log('PASS: authenticated saved XP, complete ranking only, signed immutable link, tamper rejection, private-field exclusion, destinations, native browser fallback')
  if(process.env.WRITE_SHARE_TEST_TOKEN)fs.writeFileSync(process.env.WRITE_SHARE_TEST_TOKEN,token)
})().catch(err=>{console.error(err);process.exitCode=1})
