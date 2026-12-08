import { verifyAdminRequest } from '@/lib/admin-auth'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { CLOSED_TEST_COLLECTION, isClosedTestState, type ClosedTestApplicant } from '@/lib/closed-test'

export const runtime = 'nodejs'
const headers = { 'Cache-Control': 'no-store' }

async function authorize(req: Request) {
  const auth = await verifyAdminRequest(req)
  if (!auth.authorized) return Response.json({ error: 'Acesso reservado à administração.' }, { status: auth.status, headers })
  if (!auth.adminUser || !['owner', 'admin'].includes(auth.adminUser.role)) {
    return Response.json({ error: 'Não tens autorização para consultar estas inscrições.' }, { status: 403, headers })
  }
  return null
}

export async function GET(req: Request) {
  const denied = await authorize(req)
  if (denied) return denied
  try {
    const snapshot = await getAdminFirestore().collection(CLOSED_TEST_COLLECTION).orderBy('createdAt', 'desc').get()
    const applicants: ClosedTestApplicant[] = snapshot.docs.map((doc: FirebaseFirestore.QueryDocumentSnapshot) => {
      const data = doc.data()
      return { id: doc.id, email: data.email, status: isClosedTestState(data.status) ? data.status : 'pending', createdAt: data.createdAt, updatedAt: data.updatedAt }
    })
    return Response.json({ applicants }, { headers })
  } catch {
    return Response.json({ error: 'Não foi possível carregar as inscrições.' }, { status: 503, headers })
  }
}

export async function PATCH(req: Request) {
  const denied = await authorize(req)
  if (denied) return denied
  try {
    const { id, status } = await req.json()
    if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id) || !isClosedTestState(status)) {
      return Response.json({ error: 'Estado ou inscrição inválidos.' }, { status: 400, headers })
    }
    await getAdminFirestore().collection(CLOSED_TEST_COLLECTION).doc(id).update({ status, updatedAt: new Date().toISOString() })
    return Response.json({ ok: true }, { headers })
  } catch {
    return Response.json({ error: 'Não foi possível atualizar a inscrição.' }, { status: 503, headers })
  }
}

export async function DELETE(req: Request) {
  const denied = await authorize(req)
  if (denied) return denied
  const id = new URL(req.url).searchParams.get('id')
  if (!id || !/^[a-f0-9]{64}$/.test(id)) return Response.json({ error: 'Inscrição inválida.' }, { status: 400, headers })
  try {
    await getAdminFirestore().collection(CLOSED_TEST_COLLECTION).doc(id).delete()
    return Response.json({ ok: true }, { headers })
  } catch {
    return Response.json({ error: 'Não foi possível apagar a inscrição.' }, { status: 503, headers })
  }
}
