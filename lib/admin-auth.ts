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

const ADMIN_WHITELIST = new Set([
  'ricardo19correia@gmail.com',
  'suporte@acordaportugal.pt',
  'admin@acordaportugal.pt',
  'contacto@acordaportugal.pt',
  ...(process.env.OWNER_EMAIL ? [process.env.OWNER_EMAIL.trim().toLowerCase()] : []),
  ...(process.env.ADMIN_EMAILS ? process.env.ADMIN_EMAILS.split(',').map((e) => e.trim().toLowerCase()) : []),
])

const ADMIN_UID_WHITELIST = new Set([
  ...(process.env.OWNER_UID ? [process.env.OWNER_UID.trim()] : []),
  ...(process.env.ADMIN_UIDS ? process.env.ADMIN_UIDS.split(',').map((u) => u.trim()) : []),
])

import { verifyStrictPlayerIdentity } from '@/lib/personal-avatar-auth'

/** Only Firebase-verified account information can confer administrative rights. */
async function verifyFirebaseIdToken(token: string) {
  try {
    const identity = await verifyStrictPlayerIdentity(token)
    if (!identity || identity.anonymous) return null
    return {
      uid: identity.uid,
      email: (identity.email || '').trim().toLowerCase(),
      emailVerified: identity.emailVerified === true,
      displayName: identity.name || '',
      customClaims: identity.customClaims || {},
    }
  } catch { return null }
}

/**
 * Validação rigorosa no servidor para pedidos à Master Control
 */
export async function verifyAdminRequest(req: Request): Promise<{
  authorized: boolean
  adminUser?: AdminUserRecord
  verifiedEmail?: string
  verifiedUid?: string
  error?: string
  status: number
}> {
  try {
    const authHeader = req.headers.get('authorization')
    let token = ''

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7).trim()
    }

    if (!token) {
      const customTokenHeader = req.headers.get('x-admin-token')
      if (customTokenHeader) {
        token = customTokenHeader.trim()
      }
    }

    if (!token) {
      return {
        authorized: false,
        error: 'Token de autenticação não fornecido no cabeçalho Authorization.',
        status: 401,
      }
    }

    const verified = await verifyFirebaseIdToken(token)
    if (!verified) {
      return {
        authorized: false,
        error: 'Token de autenticação inválido ou expirado.',
        status: 401,
      }
    }

    const { uid, email, emailVerified, displayName, customClaims } = verified

    // Determinar se é o proprietário legítimo
    const isOwner =
      ADMIN_UID_WHITELIST.has(uid) ||
      (emailVerified && (email === OWNER_EMAIL || ADMIN_WHITELIST.has(email)))

    const hasAdminClaim = Boolean(
      customClaims?.admin === true ||
      customClaims?.master === true ||
      customClaims?.owner === true ||
      customClaims?.role === 'owner' ||
      customClaims?.role === 'admin'
    )

    console.log('[ADMIN AUTH AUDIT]', {
      uid,
      isOwner,
      hasAdminClaim,
    })

    let adminRecord: AdminUserRecord | null = null

    // Consultar ou gravar registo na coleção adminUsers do Firestore (com proteção contra erros)
    try {
      const { getAdminFirestore } = await import('@/lib/firebase-admin')
      const db = getAdminFirestore()
      const adminDocRef = db.collection('adminUsers').doc(uid)
      const adminDoc = await adminDocRef.get().catch(() => null)

      if (adminDoc && adminDoc.exists) {
        adminRecord = adminDoc.data() as AdminUserRecord
      } else if (isOwner) {
        adminRecord = {
          uid,
          email,
          role: 'owner',
          displayName: displayName || 'Proprietário Acorda Portugal',
          active: true,
          createdAt: new Date().toISOString(),
          lastLoginAt: new Date().toISOString(),
          permissions: ['ALL'],
        }
        void adminDocRef.set(adminRecord, { merge: true }).catch(() => {})
      }
    } catch (firestoreErr) {
      console.warn('[ADMIN AUTH] Firestore adminUsers lookup notice:', firestoreErr)
    }

    if (adminRecord && adminRecord.active !== true) {
      return { authorized: false, error: 'Conta administrativa desativada.', status: 403 }
    }

    // 1. Autorização por Proprietário (Owner)
    if (isOwner) {
      return {
        authorized: true,
        verifiedEmail: email,
        verifiedUid: uid,
        adminUser: adminRecord || {
          uid,
          email,
          role: 'owner',
          displayName: displayName || 'Proprietário Acorda Portugal',
          active: true,
          createdAt: new Date().toISOString(),
          lastLoginAt: new Date().toISOString(),
          permissions: ['ALL'],
        },
        status: 200,
      }
    }

    // 2. Autorização por Custom Claims no Token (Firebase Auth Claims)
    if (hasAdminClaim) {
      return {
        authorized: true,
        verifiedEmail: email,
        verifiedUid: uid,
        adminUser: adminRecord || {
          uid,
          email,
          role: (customClaims?.role as AdminRole) || 'admin',
          displayName: displayName || 'Administrador',
          active: true,
          createdAt: new Date().toISOString(),
          lastLoginAt: new Date().toISOString(),
          permissions: ['ALL'],
        },
        status: 200,
      }
    }

    // 3. Autorização por Documento Ativo na Coleção adminUsers
    if (adminRecord && adminRecord.active) {
      return {
        authorized: true,
        verifiedEmail: email,
        verifiedUid: uid,
        adminUser: {
          ...adminRecord,
          uid,
        },
        status: 200,
      }
    }

    // Acesso Recusado (403)
    return {
      authorized: false,
      verifiedEmail: email,
      verifiedUid: uid,
      error: `Acesso recusado (403). A conta (${email || 'Sem Email'}, UID: ${uid}) não possui privilégios de administrador.`,
      status: 403,
    }
  } catch (error: any) {
    console.error('[ADMIN AUTH ERROR]', error?.message || error)
    return {
      authorized: false,
      error: 'Erro interno ao validar autorização administrativa.',
      status: 500,
    }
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

