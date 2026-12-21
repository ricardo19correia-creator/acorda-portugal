import { NextResponse } from 'next/server'

// Older clients may still request the retired roster. Never read or recreate it.
export function GET() {
  return NextResponse.json({ opponents: [] }, { headers: { 'Cache-Control': 'no-store' } })
}
