import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'
const headers = {'Cache-Control':'private, no-store', Vary:'Authorization, Cookie'}

export async function GET() {
  return NextResponse.json({state:'coming_soon'}, {headers})
}

export async function POST() {
  return NextResponse.json({error:'O Desafia o Futuro está em construção.', state:'coming_soon'}, {status:409, headers})
}
