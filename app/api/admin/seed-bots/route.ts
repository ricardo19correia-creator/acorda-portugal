import { NextResponse } from 'next/server'

function retired() {
  return NextResponse.json({ error: 'Adversários virtuais desativados.' }, {
    status: 410, headers: { 'Cache-Control': 'no-store' },
  })
}
export const GET = retired
export const POST = retired
