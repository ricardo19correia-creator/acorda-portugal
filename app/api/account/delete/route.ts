import { verifyPlayerSession } from '@/lib/exclusive-session'
import { NextRequest, NextResponse } from 'next/server'
import { verifyAdminRequest } from '@/lib/admin-auth'
import { deleteUserCompletely } from '@/lib/account-deletion'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    let idToken = ''
    const authHeader = req.headers.get('authorization')
    if (authHeader && authHeader.startsWith('Bearer ')) {
      idToken = authHeader.split('Bearer ')[1].trim()
    }

    const body = await req.json().catch(() => ({}))
    if (!idToken && body.idToken) {
      idToken = body.idToken
    }

    if (!idToken) {
      return NextResponse.json(
        { error: 'Token de autenticação obrigatório para eliminar a conta.' },
        { status: 401 }
      )
    }

    const verified = await verifyPlayerSession(req, idToken)
    if (!verified || !verified.uid) {
      return NextResponse.json(
        { error: 'Sessão inválida ou expirada. Por favor autentica-te novamente.' },
        { status: 401 }
      )
    }

    // Se um targetUid for especificado no body, apenas administradores podem eliminar outra conta
    const targetUid = (body.targetUid && typeof body.targetUid === 'string') ? body.targetUid.trim() : verified.uid
    if (targetUid !== verified.uid) {
      // Legacy adminUsers records cannot authorize destructive operations.
      const owner = await verifyAdminRequest(new Request(req.url, { headers: { Authorization: 'Bearer ' + idToken } }))
      if (!owner.authorized || owner.adminUser?.uid !== verified.uid) {
        return NextResponse.json({ error: 'Permissão negada. Apenas o proprietário verificado pode eliminar contas de terceiros.' }, { status: 403 })
      }
      // Third-party deletion must use a dedicated audited and confirmed operation.
      return NextResponse.json({ error: 'Eliminação administrativa não disponível neste endpoint de autoeliminação.' }, { status: 403 })
    }

    // Executar a eliminação total e atómica no backend
    const summary = await deleteUserCompletely(targetUid, verified.email)

    return NextResponse.json({
      ok: true,
      success: true,
      message: 'Conta eliminada permanentemente de toda a infraestrutura.',
      summary,
    })
  } catch (err: any) {
    console.error('[ACCOUNT_DELETE_API_ERROR]', err)
    return NextResponse.json(
      { error: err?.message || 'Ocorreu um erro ao eliminar a conta no servidor.' },
      { status: 500 }
    )
  }
}
