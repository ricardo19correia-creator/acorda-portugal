import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

function retired() {
  return NextResponse.json({ success: false, error: 'Funcionalidade descontinuada.' }, { status: 410, headers: { 'Cache-Control': 'no-store' } })
}
export function GET() { return retired() }
export function POST() { return retired() }
