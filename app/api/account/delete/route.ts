import { verifyPlayerSession, cookieSecret, ownsSession, type SessionRecord } from '@/lib/exclusive-session'
import { NextRequest, NextResponse } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { verifyStrictPlayerIdentity } from '@/lib/personal-avatar-auth'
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

    let verified = await verifyPlayerSession(req, idToken)
    // Only the same authenticated UID and original session secret may resume
    // an explicitly pending self-deletion. Ordinary deleted accounts stay blocked.
    if (!verified) {
      const identity = await verifyStrictPlayerIdentity(idToken)
      if (identity && !identity.anonymous && cookieSecret(req)) {
        const db = getAdminFirestore()
        const [marker, lease] = await Promise.all([
          db.collection('deleted_accounts').doc(identity.uid).get(),
          db.collection('playerSessions').doc(identity.uid).get(),
        ])
        if (marker.data()?.status === 'DELETION_PENDING' &&
            marker.data()?.reason === 'self-delete' &&
            lease.data()?.adminBlocked !== true &&
            ownsSession(lease.data() as SessionRecord | undefined, cookieSecret(req))) verified = identity
      }
    }
    if (!verified || !verified.uid) {
      return NextResponse.json(
        { error: 'Sessão inválida ou expirada. Por favor autentica-te novamente.' },
        { status: 401 }
      )
    }

    // Se um targetUid for especificado no body, apenas administradores podem eliminar outra conta
    const targetUid = (body.targetUid && typeof body.targetUid === 'string') ? body.targetUid.trim() : verified.uid
    if (targetUid !== verified.uid) {
      // Third-party deletion must use a dedicated audited and confirmed operation.
      return NextResponse.json({ error: 'Eliminação administrativa não disponível neste endpoint de autoeliminação.' }, { status: 403 })
    }

    // Executar a eliminação total e atómica no backend
    const summary = await deleteUserCompletely(targetUid, verified.email)

    return NextResponse.json({
      ok: true,
      success: true,
      message: 'Conta e perfil principal eliminados.',
      summary,
    })
  } catch (err: any) {
    console.error('[ACCOUNT_DELETE_API_ERROR]', err instanceof Error ? err.name : 'UnknownError')
    return NextResponse.json(
      { error: 'Não foi possível concluir a eliminação. Tenta novamente ou contacta o suporte.' },
      { status: 500 }
    )
  }
}
