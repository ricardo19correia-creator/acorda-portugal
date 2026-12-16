import { ghostOnShift } from '../lib/duel-ghost-availability'
import assert from 'node:assert/strict'
import { getFirestore as adminFirestore } from 'firebase-admin/firestore'
import { POST as competition } from '../app/api/competition/route'
import { openPlayerSession, SESSION_COOKIE } from '../lib/exclusive-session'
import { verifyStrictPlayerIdentity } from '../lib/personal-avatar-auth'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { initializeApp as initClient, deleteApp as deleteClient } from 'firebase/app'
import { getAuth as initializeAuth, connectAuthEmulator, signInWithEmailAndPassword } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, doc, getDocFromServer } from 'firebase/firestore'
import { GET as online } from '../app/api/competition/rivals/online/route'
import { GET, POST } from '../app/api/admin/ghost-rivals/route'
import { OWNER_EMAIL } from '../lib/admin-auth'
import { GHOST_TEST_PROJECT, ghostsAdminEnabled } from '../lib/competition-ghost-staging'

async function run(){
  assert.ok(ghostsAdminEnabled())
  assert.equal(process.env.NODE_ENV,'development')
  const admin=initializeApp({projectId:GHOST_TEST_PROJECT})
  const client=initClient({projectId:GHOST_TEST_PROJECT,apiKey:'demo',authDomain:'127.0.0.1'},'qa-client')
  try {
    const auth=getAuth(admin),testAuth=initializeAuth(client)
    connectAuthEmulator(testAuth,'http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST,{disableWarnings:true})
    const firestore=getFirestore(client)
    const [host,port]=process.env.FIRESTORE_EMULATOR_HOST!.split(':')
    connectFirestoreEmulator(firestore,host,Number(port))
    const localPassword='Ghost-stage-only-qa!'
    const req=(token?:string, body?:object)=>new Request('http://127.0.0.1/api/admin/ghost-rivals',{
      method:body?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},
      body:body?JSON.stringify(body):undefined,
    })
    assert.equal((await GET(req())).status,401)
    const publicResponse=await online()
    assert.equal(publicResponse.status,200)
    assert.deepEqual(await publicResponse.json(),{rivals:[]})
    const ordinary='qa-rival-player@example.test'
    await auth.createUser({email:ordinary,password:localPassword,emailVerified:true})
    const ordinarySession=await signInWithEmailAndPassword(testAuth,ordinary,localPassword)
    const ordinaryToken=await ordinarySession.user.getIdToken()
    assert.equal((await GET(req(ordinaryToken))).status,403)
    assert.equal((await POST(req(ordinaryToken,{action:'create',name:'Não autorizado',district:'Porto',skill:'easy'}))).status,403)
    const owner=await auth.createUser({email:OWNER_EMAIL,password:localPassword,emailVerified:false})
    let ownerSession=await signInWithEmailAndPassword(testAuth,OWNER_EMAIL,localPassword)
    assert.equal((await GET(req(await ownerSession.user.getIdToken()))).status,403)
    await auth.updateUser(owner.uid,{emailVerified:true})
    ownerSession=await signInWithEmailAndPassword(testAuth,OWNER_EMAIL,localPassword)
    const ownerToken=await ownerSession.user.getIdToken()
    const result=await POST(req(ownerToken,{action:'create',name:'Rival Controlo QA',district:'Porto',skill:'easy'}))
    assert.equal(result.status,200,await result.clone().text())
    const { rivals }=await result.json()
    const bot=rivals.find((item:any)=>item.identity.displayName==='Rival Controlo QA')
    assert.ok(bot)
    assert.equal((await POST(req(ownerToken,{action:'setState',uid:bot.identity.uid,state:'active'}))).status,200)
    const stageDb=adminFirestore(admin)
    const ordinaryIdentity=await verifyStrictPlayerIdentity(ordinaryToken)
    assert.ok(ordinaryIdentity)
    const claim=await openPlayerSession(ordinaryIdentity,'','claim',{platform:'web',deviceId:'qa-stage'})
    const session=claim?.secret
    assert.ok(session)
    const gameRequest=(body:object, useCookie=true)=>new Request('http://127.0.0.1/api/competition',{
      method:'POST',headers:{Authorization:'Bearer '+ordinaryToken,'Content-Type':'application/json',
        ...(useCookie?{Cookie:SESSION_COOKIE+'='+session}:{})},body:JSON.stringify(body),
    })
    const search={mode:'queue',action:'search'}
    assert.equal((await competition(gameRequest(search,false))).status,401)
    const firstSearch=await competition(gameRequest(search))
    assert.equal(firstSearch.status,200,await firstSearch.clone().text())
    assert.equal((await firstSearch.json()).state,'search')
    await stageDb.collection('competitionTickets').doc(ordinaryIdentity.uid).update({joined:Date.now()-16_000})
    const afterWait=await competition(gameRequest(search))
    assert.equal(afterWait.status,200,await afterWait.clone().text())
    const response=await afterWait.json()
    if(ghostOnShift(bot.identity.uid,0,Date.now())){
      const {match}=response
      assert.ok(match.players.some((p:any)=>p.uid===bot.identity.uid))
      assert.equal(match.reveal,null)
      assert.ok(!('correct' in match.question))
      assert.equal((await competition(gameRequest({mode:'match',action:'poll',id:match.id}))).status,200)
    }else assert.equal(response.state,'search','An offline rival should not join')
    assert.equal((await POST(req(ownerToken,{action:'setState',uid:bot.identity.uid,state:'paused'}))).status,200)
    assert.equal((await POST(req(ownerToken,{action:'setState',uid:bot.identity.uid,state:'retired'}))).status,200)
    // Registry is private even if the owner token is used directly from a client.
    await assert.rejects(getDocFromServer(doc(firestore,'competitionGhostRegistry',bot.identity.uid)),{
      code:'permission-denied',
    })
    process.env.ACORDA_GHOST_TEST='0'
    assert.equal((await GET(req(ownerToken))).status,404)
    assert.equal((await online()).status,404)
    console.log('PASS: owner-only endpoint; absent/unverified/other denied, create/activate/pause/retire, direct registry read denied, qualified player can start League duel through /api/competition, disabled route 404')
  }finally{await deleteClient(client);await deleteApp(admin)}
}
run().catch(error=>{console.error(error);process.exitCode=1})
