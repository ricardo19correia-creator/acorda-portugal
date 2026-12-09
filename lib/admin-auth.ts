export type AdminRole = 'owner' | 'admin' | 'moderator'

export interface AdminUserRecord {
  uid: string
  email: string
  role: AdminRole
  displayName: string
  active: boolean
  createdAt: any
  lastLoginAt?: any
  permissions?: string[]
}

export interface AdminAuditLogEntry {
  id?: string
  timestamp: any
  adminUid: string
  adminEmail: string
  action: string
  entity: string
  entityId: string
  details?: string
  previousValue?: any
  newValue?: any
  status: 'SUCCESS' | 'FAILED'
  ip?: string
}

export const OWNER_EMAIL = 'ricardo19correia@gmail.com'

import { verifyStrictPlayerIdentity } from '@/lib/personal-avatar-auth'

/** Only the founder's verified Firebase email grants access. Display names,
 * profile fields, anonymous accounts and previously stored roles cannot grant it.
 */
export function isVerifiedOwner(identity: { anonymous?: boolean; emailVerified?: boolean; email?: string } | null): boolean {
  return !!identity && identity.anonymous === false && identity.emailVerified === true &&
    identity.email?.trim().toLowerCase() === OWNER_EMAIL
}

export async function verifyAdminRequest(req: Request): Promise<{
  authorized: boolean
  adminUser?: AdminUserRecord
  verifiedEmail?: string
  verifiedUid?: string
  error?: string
  status: number
}> {
  const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) return {authorized:false,status:401,error:'Inicia sessão com a tua conta de proprietário.'}
  try {
    const identity = await verifyStrictPlayerIdentity(token)
    if (!identity || identity.anonymous) return {authorized:false,status:401,error:'Sessão inválida ou expirada.'}
    if (!isVerifiedOwner(identity)) {
      const sameEmail = identity.email?.trim().toLowerCase() === OWNER_EMAIL
      return {authorized:false,status:403,error:sameEmail ? 'O email da conta proprietária ainda não está verificado. Entra através do Google com esse mesmo email e valida novamente.' : 'A conta ligada não é a conta proprietária. Troca para a conta Google autorizada.'}
    }
    const { getAdminFirestore } = await import('@/lib/firebase-admin')
    const db = getAdminFirestore()
    const [record,deleted] = await Promise.all([db.collection('adminUsers').doc(identity.uid).get(),db.collection('deleted_accounts').doc(identity.uid).get()])
    if (deleted.exists || (record.exists && record.data()?.active === false)) return {authorized:false,status:403,error:'Conta administrativa desativada.'}
    const adminUser: AdminUserRecord = {
      uid: identity.uid, email: OWNER_EMAIL, role:'owner', displayName:identity.name || 'Ricardo Moreira',
      active:true, createdAt:record.data()?.createdAt || new Date().toISOString(), permissions:['ALL'],
    }
    // Other game APIs use this record for moderation. It never grants access here.
    if (!record.exists) await record.ref.set(adminUser)
    return {authorized:true,status:200,adminUser,verifiedEmail:OWNER_EMAIL,verifiedUid:identity.uid}
  } catch {
    return {authorized:false,status:503,error:'Não foi possível verificar a autorização. Tenta novamente.'}
  }
}

/**
 * Regista uma ação administrativa no log imutável de auditoria
 */
export async function recordAdminAuditLog(entry: Omit<AdminAuditLogEntry, 'timestamp'>): Promise<string> {
  try {
    const { getAdminFirestore } = await import('@/lib/firebase-admin')
    const db = getAdminFirestore()
    const logRef = db.collection('adminAuditLogs').doc()
    await logRef.set({
      ...entry,
      id: logRef.id,
      timestamp: new Date().toISOString(),
    })
    return logRef.id
  } catch (err) {
    console.warn('[ADMIN AUDIT LOG] Fallback notice:', err)
    return ''
  }
}

