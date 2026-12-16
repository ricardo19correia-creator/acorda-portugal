import { NextResponse } from 'next/server'
import { getAdminFirestore } from '@/lib/firebase-admin'
import { matchStartBlock } from '@/lib/admin-game-settings'
import { readVirtualRoster } from '@/lib/virtual-opponents'
export const dynamic='force-dynamic'
export const runtime='nodejs'
const headers={'Cache-Control':'no-store'}
export async function GET(){
  try{
    if(await matchStartBlock(true))return NextResponse.json({opponents:[]},{headers})
    const roster=await readVirtualRoster(getAdminFirestore())
    const opponents=roster.enabled?roster.profiles.filter(p=>p.active).map(p=>({
      userId:p.id,displayName:p.name,photoURL:p.avatar,district:p.district,
      level:1+Math.floor(p.xp/500),xp:p.xp,matches:p.matches,answers:p.answers,correct:p.correct,
      kind:'virtual'
    })):[]
    return NextResponse.json({opponents},{headers})
  }catch{return NextResponse.json({error:'Adversários temporariamente indisponíveis.'},{status:503,headers})}
}
