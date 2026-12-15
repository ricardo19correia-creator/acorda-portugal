import { getAdminApp, getAdminCredentials, getAdminFirestore } from '@/lib/firebase-admin'
export type Registration = {status:'google'|'password'|'both'|'federated'|'missing'|'unsupported'|'disabled';email:string|null;verified:boolean|null;providers:string[];createdAt:string|null;lastSignIn:string|null}
// Firebase-owned provider records establish a real registered identity. This
// is ranking eligibility only; it does not enable any new sign-in method.
const FEDERATED_PROVIDERS = new Set(['facebook.com','apple.com','github.com','microsoft.com','twitter.com','yahoo.com'])
const date=(v:unknown)=>{const n=Number(v);return Number.isFinite(n)&&n>0?new Date(n).toISOString():null}
export function registrationOf(record?:any, verifiedProvider?:unknown):Registration{
  if(!record)return {status:'missing',email:null,verified:null,providers:[],createdAt:null,lastSignIn:null}
  const providers:string[]=Array.isArray(record.providerUserInfo)?record.providerUserInfo.map((p:any)=>p.providerId).filter((p:unknown)=>typeof p==='string'):[]
  // A server-verified session can resolve missing provider metadata, but never
  // override an explicit unsupported provider, missing Auth record or disabled account.
  const noProviderMetadata=providers.length===0
  const google=providers.includes('google.com') || (noProviderMetadata && verifiedProvider==='google.com')
  if(google&&!providers.includes('google.com'))providers.push('google.com')
  // Password accounts can be returned without a password entry in providerUserInfo.
  // Use only Identity Toolkit's server-side password metadata, never a Firestore
  // profile/email supplied by a client. Federated identities are classified separately below.
  const passwordUpdatedAt=Number(record.passwordUpdatedAt)
  const password=providers.includes('password') ||
    (noProviderMetadata && ((Number.isFinite(passwordUpdatedAt) && passwordUpdatedAt>0) || verifiedProvider==='password'))
  if(password&&!providers.includes('password'))providers.push('password')
  const federated=providers.some(p=>FEDERATED_PROVIDERS.has(p))
  const primary=typeof record.email==='string'&&record.email.trim()?record.email.trim():null
  const linkedEmails:string[]=[...new Set<string>((Array.isArray(record.providerUserInfo)?record.providerUserInfo:[])
    .filter((p:any)=>p && (p.providerId==='google.com'||FEDERATED_PROVIDERS.has(p.providerId)))
    .map((p:any)=>typeof p.email==='string'?p.email.trim():'').filter(Boolean))]
  const email=primary||(linkedEmails.length===1?linkedEmails[0]:null)
  return {status:record.disabled?'disabled':!email?'unsupported':google&&password?'both':google?'google':password?'password':federated?'federated':'unsupported',email,verified:primary&&typeof record.emailVerified==='boolean'?record.emailVerified:null,providers,createdAt:date(record.createdAt),lastSignIn:date(record.lastLoginAt)}
}
export const isRegistered=(r?:Registration)=>!!r&&['google','password','both','federated'].includes(r.status)
/** Server-side lookup; no password hashes, tokens or other credential fields leave this module. */
export async function lookupRegistrations(ids:string[]):Promise<Map<string,Registration>>{
  const unique=[...new Set(ids)]
  const map=new Map<string,Registration>()
  if(!unique.length)return map
  const credential=getAdminApp().options.credential
  if(!credential)throw new Error('Auth credentials unavailable')
  const {access_token}=await credential.getAccessToken()
  const {projectId}=getAdminCredentials()
  const chunks:string[][]=[]
  for(let i=0;i<unique.length;i+=100)chunks.push(unique.slice(i,i+100))
  await Promise.all(chunks.map(async localId=>{
    const response=await fetch('https://identitytoolkit.googleapis.com/v1/projects/'+encodeURIComponent(projectId)+'/accounts:lookup',{
      method:'POST',headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},body:JSON.stringify({localId}),cache:'no-store',signal:AbortSignal.timeout(10000)
    })
    if(!response.ok)throw new Error('Firebase account lookup unavailable')
    const body=await response.json()
    if(body.users!==undefined&&!Array.isArray(body.users))throw new Error('Invalid Firebase response')
    const records=new Map<string,any>((body.users||[]).map((u:any)=>[u.localId,u]))
    await Promise.all(localId.map(async uid=>{
      const record=records.get(uid)
      let registration=registrationOf(record)
      // The exact Auth lookup must establish that the UID still exists and has
      // an email. Only a private, server-written verified provider can fill
      // an omitted provider field; client profile data is never proof.
      if(registration.status==='unsupported' && registration.email && registration.providers.length===0){
        const lease=await getAdminFirestore().collection('playerSessions').doc(uid).get()
        const proof=lease.data()
        if(lease.exists && proof?.adminBlocked!==true)registration=registrationOf(record,proof?.verifiedProvider)
      }
      if(registration.status==='unsupported'){
        const proofTypes=registration.providers.map(p=>['google.com','password','facebook.com','apple.com','github.com','microsoft.com','twitter.com','yahoo.com','anonymous','phone','custom'].includes(p)?p:'other')
        console.info('[AUTH_REGISTRATION_EXCLUDED]',JSON.stringify({hasEmail:!!registration.email,providers:proofTypes,hasPasswordMetadata:Number(record?.passwordUpdatedAt)>0}))
      }
      map.set(uid,registration)
    }))
  }))
  return map
}
