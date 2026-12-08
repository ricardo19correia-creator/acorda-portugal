import { NextResponse } from 'next/server'
export async function POST() {
  return NextResponse.json({error:'O evento por equipas foi arquivado. Participa na Coroa de Portugal.'}, {status:410})
}
