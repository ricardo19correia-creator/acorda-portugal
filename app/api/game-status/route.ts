import { NextResponse } from 'next/server'
import { readGameServiceSettings } from '@/lib/admin-game-settings'
export const dynamic='force-dynamic'
export async function GET(){
  try{return NextResponse.json(await readGameServiceSettings(),{headers:{'Cache-Control':'no-store'}})}
  catch{return NextResponse.json({error:'Estado indisponível.'},{status:503,headers:{'Cache-Control':'no-store'}})}
}
