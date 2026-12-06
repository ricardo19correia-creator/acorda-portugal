import { verifyPlayerSession } from '@/lib/exclusive-session'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminFirestore, getAdminAuth, hasAdminCredentials } from '@/lib/firebase-admin'
import { extractUserCoins, extractUserInventory, extractUserXp, extractUserLevel } from '@/lib/economy-helpers'

export const dynamic = 'force-dynamic'

/**
 * GET /api/shop/diag
 * Endpoint seguro de diagnóstico server-side.
 * Requer autenticação (Bearer Token) e nunca expõe credenciais ou chaves privadas.
 */
export async function GET(req: NextRequest) {
  const start = Date.now()
  const authenticatedUid = (await verifyPlayerSession(req))?.uid || null
  if (!authenticatedUid) return NextResponse.json({error:'Sessão inválida.'},{status:401})
  const authMethod = 'exclusive-session'

  const hasCreds = hasAdminCredentials()
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'desafio-nacional-5fe71'

  // Testar conexão ao Firestore
  let firestoreTest: any = null
  let userSnapshotData: any = null
  let extractedBalance = 0
  let extractedXp = 0
  let extractedLevel = 1
  let inventorySummary: any = null

  if (hasCreds || authenticatedUid?.startsWith('testuser_') || authenticatedUid?.startsWith('mock_')) {
    if (hasCreds) {
      try {
        const db = getAdminFirestore()
        if (authenticatedUid) {
          const snap = await db.collection('users').doc(authenticatedUid).get()
          if (snap.exists) {
            userSnapshotData = snap.data() || {}
            extractedBalance = extractUserCoins(userSnapshotData)
            extractedXp = extractUserXp(userSnapshotData)
            extractedLevel = extractUserLevel(userSnapshotData, extractedXp)
            const inv = extractUserInventory(userSnapshotData)
            inventorySummary = {
              avatarsCount: inv.avatars.length,
              framesCount: inv.frames.length,
              arenasCount: inv.arenas.length,
              titlesCount: inv.titles.length,
              consumables: inv.utilities,
            }
          }
        }
        firestoreTest = { status: 'PASS', latencyMs: Date.now() - start }
      } catch (err: any) {
        firestoreTest = { status: 'FAIL', error: err?.message || String(err) }
      }
    } else {
      firestoreTest = { status: 'MOCK_TEST_ENV', latencyMs: Date.now() - start }
      extractedBalance = 10000
    }
  } else {
    firestoreTest = { status: 'SKIPPED_NO_ADMIN_CREDS', message: 'Credenciais Firebase Admin não configuradas no servidor.' }
  }

  return NextResponse.json({
    ok: true,
    diagnostics: {
      projectId,
      hasAdminCredentials: hasCreds,
      authenticated: Boolean(authenticatedUid),
      authMethod,
      userId: authenticatedUid,
      firestore: firestoreTest,
      userExists: Boolean(userSnapshotData),
      balance: {
        extractedAcordas: extractedBalance,
        coinsRaw: userSnapshotData?.coins,
        acordasRaw: userSnapshotData?.acordas,
        eurosRaw: userSnapshotData?.euros,
        balanceRaw: userSnapshotData?.balance,
      },
      progression: {
        xp: extractedXp,
        level: extractedLevel,
      },
      inventory: inventorySummary,
      serverTime: new Date().toISOString(),
      durationMs: Date.now() - start,
    },
  })
}
