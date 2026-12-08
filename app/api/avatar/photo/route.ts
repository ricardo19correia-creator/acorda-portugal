export const dynamic = 'force-dynamic'

export async function POST() {
  return Response.json({ ok: false, error: 'As fotografias pessoais foram desativadas. Escolhe um avatar oficial do jogo.' }, { status: 410, headers: { 'Cache-Control': 'no-store' } })
}
