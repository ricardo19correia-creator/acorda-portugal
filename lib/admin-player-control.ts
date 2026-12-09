import { FieldValue } from 'firebase-admin/firestore'
import { extractUserCoins, extractUserXp, getCanonicalBalancePayload } from '@/lib/economy-helpers'
import { calculateLevelProgress } from '@/lib/progression'
import { getAdminFirestore } from '@/lib/firebase-admin'
import type { AdminUserRecord } from '@/lib/admin-auth'
import { VERIFIED_PRESENCE_COLLECTION } from '@/lib/presence-core'
import { SESSION_COLLECTION } from '@/lib/exclusive-session'
import { VALID_DISTRICTS } from '@/data/districts'

const text = (v: unknown, n=200) => typeof v === 'string' ? v.slice(0,n) : ''
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : 0
export const validAdminUid=(id:unknown):id is string => typeof id==='string' && /^[\w-]{1,128}$/.test(id)
export function adminDate(value:any):string|null {
  try {
    const d = value?.toDate ? value.toDate() : value == null ? null : new Date(value)
    return d && Number.isFinite(d.getTime()) ? d.toISOString() : null
  } catch {return null}
}
export function adminPlayer(uid:string,p:any) {
  const xp = extractUserXp(p)
  return {uid,displayName:text(p.displayName||p.name)||'Jogador',username:text(p.username),email:text(p.email),district:text(p.district),city:text(p.city),coins:extractUserCoins(p),xp,level:calculateLevelProgress(xp).currentLevel.level,
    wins:num(p.wins1v1??p.wins??p.stats?.wins),losses:num(p.losses1v1??p.losses??p.stats?.losses),
    rating:num(p.competitionRating??p.rating??p.elo),gamesPlayed:num(p.gamesPlayed??p.stats?.totalGames),
    correctAnswers:num(p.correctAnswers??p.stats?.correctAnswers),totalQuestions:num(p.totalQuestions??p.stats?.totalQuestions),
    banned:p.banned===true,suspended:p.suspended===true,accountStatus:p.banned===true?'BANNED':p.suspended===true?'SUSPENDED':'ACTIVE',
    createdAt:adminDate(p.createdAt),lastPlayedDate:text(p.lastPlayedDate),lastActiveAt:adminDate(p.lastActiveAt),
    banReason:text(p.banReason),suspendReason:text(p.suspendReason),unlockedAchievements:Array.isArray(p.unlockedAchievements)?p.unlockedAchievements.filter((x:any)=>typeof x==='string').slice(0,200):[],
    title:text(p.title||p.equippedTitle),vip:p.isVip===true||p.vip===true}
}
export function adminGame(id:string,d:any){
  return {id,userId:text(d.userId),category:text(d.category||d.categorySlug),score:num(d.score),correctAnswers:num(d.correctAnswers),totalQuestions:num(d.totalQuestions),xpEarned:num(d.xpEarned),coinsEarned:num(d.coinsEarned),date:adminDate(d.processedAt||d.createdAt)}
}
export function adminTransaction(id:string,d:any){
  return {id,type:text(d.type),userId:text(d.userId),amount:num(d.amount),reason:text(d.reason||d.description,300),date:adminDate(d.createdAt||d.timestamp)}
}
export class AdminControlError extends Error {constructor(message:string,public status=400){super(message)}}
const boundedInt=(v:unknown,min:number,max:number)=>typeof v==='number' && Number.isSafeInteger(v)&&v>=min&&v<=max

/** Wallet, public ranking and audit are committed atomically. No stale balance read,
 * no arbitrary profile patch, no negative or non-integer virtual currency. */
export async function mutateAdminPlayer(admin:AdminUserRecord,uid:string,action:string, data:any={}){
  if(!validAdminUid(uid))throw new AdminControlError('UID inválido.')
  if(!['ban','suspend','restore','disconnect','update_stats','adjust_coins','restore_founder_balance'].includes(action))throw new AdminControlError('Ação desconhecida.')
  if(admin.uid===uid&&['ban','suspend','disconnect'].includes(action))throw new AdminControlError('A conta proprietária não pode ser bloqueada por este painel.')
  const founderRestore=action==='restore_founder_balance'
  if(founderRestore&&(admin.role!=='owner'||admin.uid!==uid))throw new AdminControlError('Operação reservada à própria conta proprietária.',403)
  const reason=founderRestore?'Reposição única do saldo do fundador autorizada em 09/12/2026':text(data?.reason,300).trim()
  if(['ban','suspend','adjust_coins','disconnect'].includes(action)&&!reason)throw new AdminControlError('Indica o motivo da ação.')
  const db=getAdminFirestore(),user=db.collection('users').doc(uid),pub=db.collection('publicProfiles').doc(uid)
  const audit=founderRestore?db.collection('adminAuditLogs').doc('founder_balance_restore_20261209'):db.collection('adminAuditLogs').doc()
  const receipt=user.collection('transactions').doc(audit.id)
  return db.runTransaction(async(tx:any)=>{
    const [snap,deleted]=await Promise.all([tx.get(user),tx.get(db.collection('deleted_accounts').doc(uid))])
    if(!snap.exists||deleted.exists)throw new AdminControlError('Jogador não encontrado.',404)
    const p=snap.data()||{},before=adminPlayer(uid,p),update:Record<string,any>={updatedAt:FieldValue.serverTimestamp()},publicUpdate:Record<string,any>={}
    let after={...before}
    if(founderRestore){
      const already=await tx.get(audit)
      if(already.exists)return {message:'Reposição do fundador já registada.',updatedUser:before}
    }
    if(action==='adjust_coins'||founderRestore){
      const amount=founderRestore?Math.max(0,4000000-before.coins):data.amount
      if(!boundedInt(amount,-1000000000,1000000000)||(!founderRestore&&amount===0))throw new AdminControlError('O ajuste deve ser um inteiro diferente de zero (máximo 1 000 000 000).')
      const next=before.coins+amount
      if(!boundedInt(next,0,Number.MAX_SAFE_INTEGER))throw new AdminControlError('Saldo insuficiente ou inválido.')
      Object.assign(update,getCanonicalBalancePayload(next))
      for(const alias of ['acorda','acordasVirtuais','virtualAcordas','moeda','saldo','virtualMoney','walletBalance'])if(alias in p)update[alias]=next
      if(p.wallet&&typeof p.wallet==='object')for(const key of Object.keys(p.wallet))if(['coins','acordas','euros','moedas','saldo','balance','walletBalance','virtualAcordas','acordasVirtuais','acorda','moeda','virtualMoney'].includes(key))update['wallet.'+key]=next
      after.coins=next
      if(amount!==0){
        const entry={id:receipt.id,userId:uid,type:amount>0?'ADMIN_CREDIT':'ADMIN_DEBIT',amount:Math.abs(amount),reason,adminUid:admin.uid,createdAt:FieldValue.serverTimestamp()}
        tx.create(receipt,entry);tx.create(db.collection('transactions').doc(audit.id),entry)
      }
    }else if(action==='update_stats'){
      if(data.xp!==undefined){
        if(!boundedInt(data.xp,0,1000000000))throw new AdminControlError('XP inválido.')
        const xp=data.xp,level=calculateLevelProgress(xp).currentLevel.level
        Object.assign(update,{xp,totalXp:xp,level,'stats.totalXp':xp})
        Object.assign(publicUpdate,{xp,level})
        Object.assign(after,{xp,level})
      }
      if(data.district!==undefined){
        if(!VALID_DISTRICTS.includes(data.district))throw new AdminControlError('Distrito inválido.')
        update.district=data.district;publicUpdate.district=data.district;after.district=data.district
      }
      if(data.xp===undefined&&data.district===undefined)throw new AdminControlError('Indica XP ou distrito.')
    }else if(action==='ban'||action==='suspend'||action==='restore'){
      const banned=action==='ban',suspended=action==='suspend'
      const status=banned?'BANNED':suspended?'SUSPENDED':'ACTIVE'
      Object.assign(update,{banned,suspended,accountStatus:status,banReason:banned?reason:null,suspendReason:suspended?reason:null,suspendedUntil:null})
      Object.assign(publicUpdate,{banned:banned||suspended,suspended})
      Object.assign(after,{banned,suspended,accountStatus:status,banReason:banned?reason:'',suspendReason:suspended?reason:''})
    }
    if(['ban','suspend','disconnect'].includes(action)){
      // Private server lease and public presence are revoked together.
      tx.set(db.collection(SESSION_COLLECTION).doc(uid),{isActive:false,...(action==='disconnect'?{}:{adminBlocked:true})},{merge:true})
      tx.set(db.collection(VERIFIED_PRESENCE_COLLECTION).doc(uid),{online:false,isOnline:false,expiresAt:0,lastSeen:Date.now(),currentGameId:null},{merge:true})
      tx.set(db.collection('publicPresence').doc(uid),{online:false,isOnline:false,lastSeen:Date.now(),currentGameId:null},{merge:true})
    }
    if(action==='restore')tx.set(db.collection(SESSION_COLLECTION).doc(uid),{adminBlocked:false},{merge:true})
    tx.update(user,update)
    if(Object.keys(publicUpdate).length)tx.set(pub,{...publicUpdate,updatedAt:FieldValue.serverTimestamp()},{merge:true})
    tx.create(audit,{id:audit.id,timestamp:new Date().toISOString(),adminUid:admin.uid,adminEmail:admin.email,action:'PLAYER_'+action.toUpperCase(),entity:'USER',entityId:uid,details:reason||action,previousValue:before,newValue:after,status:'SUCCESS'})
    return {message:(action==='adjust_coins'||founderRestore)?'Saldo atualizado: '+after.coins.toLocaleString('pt-PT')+' Acordas.':'Ação registada com sucesso.',updatedUser:after}
  })
}
