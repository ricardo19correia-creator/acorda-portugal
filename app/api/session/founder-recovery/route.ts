import { NextResponse } from 'next/server'
import { createHash, randomUUID } from 'node:crypto'
import { getAdminApp, getAdminCredentials, getAdminFirestore } from '@/lib/firebase-admin'
import { verifyStrictPlayerIdentity } from '@/lib/personal-avatar-auth'
import { bearerToken } from '@/lib/exclusive-session'
import { FOUNDER_EMAIL, verifyGoogleOwnerProof, verifyGoogleOwnerAccess, verifiedFirebaseGoogleOwnerSubject } from '@/lib/founder-google-proof'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const MIGRATION='founder-identity-repair-2026-12-09-r1'
const JOURNAL='founder-google-link-verified-2026-12-11-r1'
const headers={'Cache-Control':'private, no-store'}
const deny=(status=403)=>NextResponse.json({ok:false},{status,headers})
const norm=(v:unknown)=>typeof v==='string'?v.trim().toLowerCase():''
const google=(u:any)=>Array.isArray(u?.providerUserInfo)?u.providerUserInfo.find((p:any)=>p.providerId==='google.com'):null
const subjectOf=(p:any)=>typeof p?.rawId==='string'&&p.rawId?p.rawId:p?.federatedId

/** Only the previously archived founder source can recover the verified
 * Google provider, and only with independently verified fresh Google proof.
 * No client-supplied UID, email, password or administrative privilege. */
export async function POST(request:Request) {
  let stage='identity'
  let lock:any=null
  let lease=''
  try {
    if (Number(request.headers.get('content-length')||0)>20000) return deny(400)
    const token=bearerToken(request)
    if(!token)return deny(401)
    const identity=await verifyStrictPlayerIdentity(token)
    const now=Math.floor(Date.now()/1000)
    if(!identity||identity.anonymous||identity.firebase.sign_in_provider!=='google.com'||!Number.isSafeInteger(identity.authTime)||identity.authTime>now+60||now-identity.authTime>300)return deny(401)
    const db=getAdminFirestore()
    const opRef=db.collection('launchOperations').doc(MIGRATION)
    const op=(await opRef.get()).data()
    if(op?.status!=='complete'||op.sourceUid!==identity.uid||typeof op.targetUid!=='string'||!/^[\w-]{1,128}$/.test(op.targetUid)||op.targetUid===identity.uid){console.info('[AUTH REPAIR] not an archived founder source');return deny(404)}
    const sourceUid=identity.uid,targetUid=op.targetUid
    stage='google_proof'
    const body=await request.json().catch(()=>({}))
    if(getAdminCredentials().projectId!=='desafio-nacional-5fe71')return deny()
    const access=await getAdminApp().options.credential.getAccessToken()
    if(typeof access?.access_token!=='string')throw new Error('ADMIN_CREDENTIAL_UNAVAILABLE')
    stage='admin_lookup'
    const admin=async(action:'lookup'|'update',data:Record<string,unknown>)=>{
      const response=await fetch('https://identitytoolkit.googleapis.com/v1/projects/desafio-nacional-5fe71/accounts:'+action,{
        method:'POST',headers:{Authorization:'Bearer '+access.access_token,'Content-Type':'application/json'},
        body:JSON.stringify(data),cache:'no-store',signal:AbortSignal.timeout(5000),
      })
      const json=await response.json().catch(()=>null)
      if(!response.ok){
        if(action==='lookup'&&response.status===400&&json?.error?.message==='USER_NOT_FOUND')return {users:[]}
        throw new Error('ADMIN_AUTH_REQUEST_FAILED')
      }
      return json||{}
    }
    const users=(await admin('lookup',{localId:[sourceUid,targetUid]})).users
    if(!Array.isArray(users))return deny()
    const source=users.find((u:any)=>u.localId===sourceUid),target=users.find((u:any)=>u.localId===targetUid)
    if(!source||source.disabled===true||!target||target.disabled===true||target.emailVerified!==true||norm(target.email)!==FOUNDER_EMAIL||(source.emailVerified===true&&norm(source.email)!==FOUNDER_EMAIL))return deny()
    // The Firebase bearer has already been validated by Google's accounts:lookup.
    // Bind its fresh Google sign-in to the exact live provider subject and the
    // verified owner email. This does not trust a client-supplied identity.
    const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'))
    let sub=verifiedFirebaseGoogleOwnerSubject(identity,claims,source,now)
    if(!sub){
      stage='google_proof'
      const config=await fetch('https://identitytoolkit.googleapis.com/admin/v2/projects/desafio-nacional-5fe71/defaultSupportedIdpConfigs/google.com',{headers:{Authorization:'Bearer '+access.access_token},cache:'no-store',signal:AbortSignal.timeout(5000)})
      const providerConfig=config.ok?await config.json():null
      const audiences=providerConfig?.enabled===true&&typeof providerConfig.clientId==='string'?[providerConfig.clientId]:[]
      sub=await verifyGoogleOwnerProof(body.googleIdToken,audiences).catch(()=>null)||await verifyGoogleOwnerAccess(body.googleAccessToken,audiences).catch(()=>null)
    }
    if(!sub){console.warn('[AUTH REPAIR] verified owner identity unavailable');return deny()}
    const providerHash=createHash('sha256').update(sub).digest('hex')
    stage='admin_lookup'
    if(google(source)&&subjectOf(google(source))!==sub){console.warn('[AUTH REPAIR] archived Google subject mismatch');return deny()}
    if(google(target)&&subjectOf(google(target))!==sub)return deny()
    const binding=async()=>{
      const rows=(await admin('lookup',{federatedUserId:[{providerId:'google.com',rawId:sub}]})).users||[]
      if(!Array.isArray(rows)||rows.length>1)throw new Error('AMBIGUOUS_PROVIDER')
      return rows[0]?.localId||null
    }
    const originalBinding=await binding()
    if(originalBinding&&originalBinding!==sourceUid&&originalBinding!==targetUid)return deny()
    if(originalBinding===sourceUid&&subjectOf(google(source))!==sub)return deny()
    if(originalBinding===targetUid&&subjectOf(google(target))!==sub)return deny()
    stage='migration_proof'
    lock=db.collection('launchOperations').doc(JOURNAL)
    lease=randomUUID()
    const acquired=await db.runTransaction(async(tx:any)=>{
      const [m,sp,tp,sd,td,sl,tl,archive,j]=await Promise.all([
        tx.get(opRef),tx.get(db.collection('users').doc(sourceUid)),tx.get(db.collection('users').doc(targetUid)),
        tx.get(db.collection('deleted_accounts').doc(sourceUid)),tx.get(db.collection('deleted_accounts').doc(targetUid)),
        tx.get(db.collection('playerSessions').doc(sourceUid)),tx.get(db.collection('playerSessions').doc(targetUid)),
        tx.get(db.collection('founderIdentityArchives').doc(MIGRATION)),tx.get(lock)
      ])
      const current=m.data()||{},a=sp.data()||{},b=tp.data()||{},d=sd.data()||{},ar=archive.data()||{},prior=j.data()
      if(current.status!=='complete'||current.sourceUid!==sourceUid||current.targetUid!==targetUid||!sp.exists||!tp.exists||td.exists||a.banned===true||a.accountStatus!=='MERGED'||a.mergedIntoUid!==targetUid||a.suspended!==true||d.reason!==MIGRATION||d.status!=='MERGED'||d.mergedIntoUid!==targetUid||sl.data()?.adminBlocked!==true||tl.data()?.adminBlocked===true||b.banned===true||b.suspended===true||b.mergedIntoUid||ar.sourceUid!==sourceUid||ar.targetUid!==targetUid)return 'denied'
      if(prior&&(prior.sourceUid!==sourceUid||prior.targetUid!==targetUid||prior.providerHash!==providerHash))return 'denied'
      if(originalBinding===targetUid&&prior?.status==='complete')return 'complete'
      if(prior?.status==='complete')return 'denied'
      if(!originalBinding&&!prior)return 'denied'
      if(prior?.status==='pending'&&Number(prior.leaseUntil)>Date.now())return 'busy'
      // The provider must have been linked to the exact archived source, or
      // already linked to the exact target following a prior verified attempt.
      tx.set(lock,{status:'pending',sourceUid,targetUid,providerHash,lease,leaseUntil:Date.now()+60000,updatedAt:new Date()},{merge:true})
      return 'acquired'
    })
    if(acquired==='complete')return NextResponse.json({ok:true,targetUid},{headers})
    if(acquired!=='acquired')return deny(acquired==='busy'?409:403)
    const finish=async(status:'complete'|'retry')=>{
      await db.runTransaction(async(tx:any)=>{const j=await tx.get(lock);if(j.data()?.lease===lease)tx.update(lock,{status,leaseUntil:0,updatedAt:new Date()})})
    }
    stage='provider_link'
    const provider={providerId:'google.com',rawId:sub,email:FOUNDER_EMAIL}
    try {
      const current=await binding()
      if(current===sourceUid)await admin('update',{localId:sourceUid,deleteProvider:['google.com']})
      else if(current&&current!==targetUid)throw new Error('BINDING_CHANGED')
      const next=await binding()
      if(next&&next!==targetUid)throw new Error('BINDING_CHANGED')
      if(!next)await admin('update',{localId:targetUid,linkProviderUserInfo:provider})
      if(await binding()!==targetUid)throw new Error('LINK_NOT_VERIFIED')
      const confirmed=(await admin('lookup',{localId:[targetUid]})).users?.[0]
      if(confirmed?.localId!==targetUid||confirmed.emailVerified!==true||norm(confirmed.email)!==FOUNDER_EMAIL||subjectOf(google(confirmed))!==sub)throw new Error('LINK_NOT_VERIFIED')
      await finish('complete')
      console.info('[AUTH REPAIR] verified founder Google provider restored')
      return NextResponse.json({ok:true,targetUid},{headers})
    } catch {
      // If the identity is unbound, restore its original link. Never alter a
      // Google identity now owned by a different account. All profiles remain intact.
      try {if(!(await binding()))await admin('update',{localId:sourceUid,linkProviderUserInfo:provider})} catch {}
      await finish('retry').catch(()=>{})
      console.warn('[AUTH REPAIR] provider link not confirmed')
      return deny(503)
    }
  } catch {
    // No raw tokens, provider identifiers, user IDs or account data in logs.
    console.warn('[AUTH REPAIR] unavailable:',stage)
    return deny(503)
  }
}
