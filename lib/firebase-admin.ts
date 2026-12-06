let adminApp: any = null

export interface FirebaseAdminValidationResult {
  valid: boolean
  missing: string[]
}

/**
 * Valida a disponibilidade das variáveis de ambiente necessárias para o Firebase Admin SDK
 * NUNCA imprime nem expõe os valores das variáveis sensíveis.
 */
export function validateFirebaseAdminConfig(): FirebaseAdminValidationResult {
  const missing: string[] = []
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
  const privateKey = process.env.FIREBASE_PRIVATE_KEY

  if (!projectId) missing.push('FIREBASE_PROJECT_ID')
  if (!clientEmail) missing.push('FIREBASE_CLIENT_EMAIL')
  if (!privateKey) missing.push('FIREBASE_PRIVATE_KEY')

  return {
    valid: missing.length === 0,
    missing,
  }
}

export function getAdminCredentials() {
  const projectId =
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    'desafio-nacional-5fe71'

  const clientEmail =
    process.env.FIREBASE_CLIENT_EMAIL ||
    process.env.FIREBASE_ADMIN_CLIENT_EMAIL ||
    process.env.FIREBASE_SERVICE_ACCOUNT_EMAIL

  const rawKey =
    process.env.FIREBASE_PRIVATE_KEY ||
    process.env.FIREBASE_ADMIN_PRIVATE_KEY ||
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY ||
    process.env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY

  return { projectId, clientEmail, rawKey }
}

export function formatPrivateKey(rawKey: string): string {
  if (!rawKey) return ''
  let key = rawKey.trim()

  // Se a chave estiver envolvida por aspas múltiplas
  while (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1).trim()
  }

  // Se for um JSON de Service Account inteiro
  if (key.startsWith('{') && key.endsWith('}')) {
    try {
      const parsed = JSON.parse(key)
      if (parsed.private_key) {
        key = parsed.private_key
      } else if (parsed.privateKey) {
        key = parsed.privateKey
      }
    } catch {
      // continuar com key normal
    }
  }

  // Se a chave for Base64
  if (!key.includes('BEGIN PRIVATE KEY') && (key.startsWith('LS0t') || key.length > 500)) {
    try {
      const decoded = Buffer.from(key, 'base64').toString('utf8')
      if (decoded.includes('BEGIN PRIVATE KEY') || decoded.includes('BEGIN RSA PRIVATE KEY')) {
        key = decoded
      }
    } catch {
      // manter original
    }
  }

  // Substituir sequências de escape \r e \n
  key = key.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\\r/g, '\n')

  return key.trim()
}

export function hasAdminCredentials(): boolean {
  const { clientEmail, rawKey } = getAdminCredentials()
  if (!clientEmail || !rawKey) return false
  const pk = formatPrivateKey(rawKey)
  return Boolean(pk && (pk.includes('BEGIN PRIVATE KEY') || pk.includes('BEGIN RSA PRIVATE KEY') || pk.length > 50))
}

let clockSynced = false
export async function syncClockSkewIfAny(): Promise<void> {
  if (clockSynced) return
  clockSynced = true
  try {
    const res = await fetch('https://www.google.com', { method: 'HEAD', signal: AbortSignal.timeout(3000) })
    const dateHeader = res.headers.get('date')
    if (dateHeader) {
      const googleTime = new Date(dateHeader).getTime()
      const localTime = Date.now()
      const offset = localTime - googleTime
      if (Math.abs(offset) > 15_000) {
        const OriginalDate = Date
        class PatchedDate extends OriginalDate {
          constructor(...args: any[]) {
            if (args.length === 0) {
              super(OriginalDate.now() - offset)
            } else {
              super(...(args as [any]))
            }
          }
          static now() {
            return OriginalDate.now() - offset
          }
        }
        // @ts-ignore
        globalThis.Date = PatchedDate
      }
    }
  } catch {}
}

/**
 * Inicialização Singleton Lazy do Firebase Admin SDK
 */
export function getAdminApp(): any {
  if (adminApp) return adminApp

  const adminAppPkg = require('firebase-admin/app')
  const { getApps, getApp, initializeApp, cert } = adminAppPkg

  if (getApps().length > 0) {
    adminApp = getApp()
    return adminApp
  }

  const { projectId, clientEmail, rawKey } = getAdminCredentials()

  if (clientEmail && rawKey) {
    try {
      const privateKey = formatPrivateKey(rawKey)
      if (privateKey && (privateKey.includes('BEGIN PRIVATE KEY') || privateKey.includes('BEGIN RSA PRIVATE KEY'))) {
        adminApp = initializeApp({
          credential: cert({
            projectId,
            clientEmail,
            privateKey,
          }),
          projectId,
        })
        return adminApp
      }
    } catch (e: any) {
      console.warn('[FIREBASE ADMIN] Erro ao inicializar com credenciais de Service Account:', e?.message || e)
    }
  }

  try {
    adminApp = initializeApp({
      projectId,
    })
  } catch (e) {
    if (getApps().length > 0) {
      adminApp = getApp()
    } else {
      throw e
    }
  }
  return adminApp
}

/**
 * Verify every token against the actual Firebase account. No development token
 * bypass, decoded-payload fallback, or unverified Google OAuth identity.
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string; email?: string } | null> {
  if (!idToken || typeof idToken !== 'string') return null
  try {
    const { verifyStrictPlayerIdentity } = await import('./personal-avatar-auth')
    const verified = await verifyStrictPlayerIdentity(idToken)
    if (!verified || verified.anonymous) return null
    return { uid: verified.uid, email: verified.email }
  } catch { return null }
}

export function getAdminAuth(): any {
  return {
    verifyIdToken: async (idToken: string) => {
      const verified = await verifyFirebaseIdToken(idToken)
      if (!verified) throw new Error('Token de autenticação inválido ou expirado.')
      return { ...verified, sub: verified.uid }
    },
  }
}

export function getAdminFirestore(): any {
  const { getFirestore } = require('firebase-admin/firestore')
  return getFirestore(getAdminApp())
}

/**
 * Diagnóstico seguro de conectividade ao Firestore (sem expor credenciais)
 */
export async function testFirestoreAdminConnection(uid?: string): Promise<{
  success: boolean
  projectId: string
  hasCredentials: boolean
  latencyMs: number
  userData?: Record<string, any> | null
  error?: string
}> {
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'desafio-nacional-5fe71'
  const hasCreds = hasAdminCredentials()
  const start = Date.now()

  try {
    const db = getAdminFirestore()
    if (uid) {
      const docSnap = await db.collection('users').doc(uid).get()
      const latencyMs = Date.now() - start
      return {
        success: true,
        projectId,
        hasCredentials: hasCreds,
        latencyMs,
        userData: docSnap.exists ? docSnap.data() : null,
      }
    }

    const testSnap = await db.collection('system_status').limit(1).get()
    const latencyMs = Date.now() - start
    return {
      success: true,
      projectId,
      hasCredentials: hasCreds,
      latencyMs,
      userData: { testDocs: testSnap.size },
    }
  } catch (err: any) {
    return {
      success: false,
      projectId,
      hasCredentials: hasCreds,
      latencyMs: Date.now() - start,
      error: err?.message || 'Falha na conexão ao Firestore Admin',
    }
  }
}
