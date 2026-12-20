import { NextResponse } from 'next/server'
export async function POST() {
  return NextResponse.json({error:'O evento por equipas foi arquivado.'}, {status:410})
}
