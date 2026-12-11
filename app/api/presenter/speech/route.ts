import { NextResponse } from 'next/server'
export const dynamic='force-dynamic'
function retired(){return NextResponse.json({error:'A locução do apresentador foi descontinuada.'},{status:410,headers:{'Cache-Control':'no-store'}})}
export const GET=retired
export const POST=retired
