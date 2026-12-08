import { NextResponse } from 'next/server'
import { verifyAdminRequest, recordAdminAuditLog } from '@/lib/admin-auth'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { mutateAdminPlayer, AdminControlError } from '@/lib/admin-player-control'
import { extractUserCoins } from '@/lib/economy-helpers'
import { ECONOMY_CONFIG } from '@/src/data/economy'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const authResult = await verifyAdminRequest(req)
  if (!authResult.authorized) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status })
  }

  try {
    const db = getAdminFirestore()

    // 1. Amostra de saldo em circulação
    const usersSnap = await db.collection('users').select('coins','acordas','acorda','euros','moedas','balance','saldo','wallet').limit(500).get()
    let totalSampleCoins = 0
    usersSnap.docs.forEach((d: any) => {
      const c = extractUserCoins(d.data())
      totalSampleCoins += isNaN(c) ? 0 : c
    })

    // 2. Transações Recentes
    const txSnap = await db.collection('transactions').orderBy('createdAt', 'desc').limit(25).get().catch(() => ({ docs: [] }))
    const recentTransactions = txSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }))

    return NextResponse.json({
      success: true,
      economy: {
        totalCirculatingCoinsSample: totalSampleCoins,
        sampleUsersCount: usersSnap.docs.length,
        config: ECONOMY_CONFIG,
        recentTransactions,
      },
    })
  } catch (error: any) {
    console.error('[API ADMIN ECONOMY GET ERROR]', error)
    return NextResponse.json({ error: 'Erro ao obter métricas de economia.' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const authResult = await verifyAdminRequest(req)
  if (!authResult.authorized || !authResult.adminUser) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status })
  }

  try {
    const {targetUid,amount,reason}=await req.json()
    const result=await mutateAdminPlayer(authResult.adminUser,targetUid,'adjust_coins',{amount,reason})
    return NextResponse.json({success:true,message:result.message,newCoins:result.updatedUser.coins},{headers:{'Cache-Control':'private, no-store'}})
  } catch (e) {
    return NextResponse.json({error:e instanceof AdminControlError?e.message:'Erro ao ajustar saldo.'},{status:e instanceof AdminControlError?e.status:500})
  }
}
