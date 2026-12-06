import { notFound } from 'next/navigation'
import { StageFixture } from './stage-fixture'
export const dynamic = 'force-dynamic'
export default async function QA({searchParams}:{searchParams:Promise<{arena?:string}>}) {
  if(process.env.VERCEL_ENV!=='preview'&&process.env.NODE_ENV==='production')notFound()
  return <StageFixture arena={(await searchParams).arena}/>
}
