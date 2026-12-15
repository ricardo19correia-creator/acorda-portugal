import { getAdminApp, getAdminCredentials } from '@/lib/firebase-admin'
export type Registration = {status:'google'|'password'|'both'|'missing'|'unsupported'|'disabled';email:string|null;verified:boolean;providers:string[];createdAt:string|null;lastSignIn:string|null}
const date=(v:unknown)=>{const n=Number(v);return Number.isFinite(n)&&n>0?new Date(n).toISOString():null}
export function registrationOf(record?:any):Registration{
  if(!record)return {status:'missing',email:null,verified:false,providers:[],createdAt:null,lastSignIn:null}
  const providers:string[]=Array.isArray(record.providerUserInfo)?record.providerUserInfo.map((p:any)=>p.providerId).filter((p:unknown)=>typeof p==='string'):[]
  const google=providers.includes('google.com')
  // Password accounts can be returned without a password entry in providerUserInfo.
  // Use only Identity Toolkit's server-side password metadata, never a Firestore
  // profile/email supplied by a client. Do not admit unrelated federated accounts.
  const passwordUpdatedAt=Number(record.passwordUpdatedAt)
  const password=providers.includes('password') ||
    (providers.length===0 && Number.isFinite(passwordUpdatedAt) && passwordUpdatedAt>0)
  if(password&&!providers.includes('password'))providers.push('password')
  const email=typeof record.email==='string'&&record.email?record.email:null
  return {status:record.disabled?'disabled':!email?'unsupported':google&&password?'both':google?'google':password?'password':'unsupported',email,verified:record.emailVerified===true,providers,createdAt:date(record.createdAt),lastSignIn:date(record.lastLoginAt)}
}
export const isRegistered=(r?:Registration)=>!!r&&['google','password','both'].includes(r.status)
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
    for(const uid of localId)map.set(uid,registrationOf(records.get(uid)))
  }))
  return map
}
