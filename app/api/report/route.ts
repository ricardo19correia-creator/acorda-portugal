import { NextResponse } from 'next/server'
import { POST as feedbackPost } from '@/app/api/feedback/route'

export const dynamic = 'force-dynamic'

/** Question reports share the canonical support persistence path. Never claim
 * success when neither Firestore nor the support system stored the report. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  if (!body || typeof body.description !== 'string' || body.description.trim().length < 10 || body.description.length > 3000) {
    return NextResponse.json({ error: 'A descrição deve ter entre 10 e 3000 caracteres.' }, { status: 400 })
  }
  const headers = new Headers(req.headers)
  headers.set('Content-Type', 'application/json')
  headers.delete('content-length')
  return feedbackPost(new Request(req.url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      type: 'pergunta',
      title: 'Reporte de pergunta',
      description: body.description,
      location: typeof body.category === 'string' ? body.category.slice(0, 100) : 'Quiz',
      pageUrl: typeof body.page === 'string' ? body.page.slice(0, 500) : '/jogar',
      source: 'quiz',
      // Identity is resolved from the current verified session, never body.userId.
    }),
  }))
}
