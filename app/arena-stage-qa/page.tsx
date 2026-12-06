import { notFound } from 'next/navigation'
import { StageFixture } from './stage-fixture'
export const dynamic = 'force-dynamic'
export default async function QA({searchParams}:{searchParams:Promise<{frame?:string;arena?:string}>}) {
  if(process.env.VERCEL_ENV!=='preview'&&process.env.NODE_ENV==='production')notFound()
  const p=await searchParams
  if(p.frame==='1')return <StageFixture arena={p.arena}/>
  return <div style={{position:'fixed',inset:0,zIndex:999999,background:'#101827',overflow:'auto',display:'flex',gap:15,padding:12,alignItems:'flex-start',justifyContent:'center',flexWrap:'wrap'}}>
    <iframe title="Coliseu 390 × 844" width="390" height="844" style={{border:'1px solid #aeb8c9'}} src="?frame=1&arena=Coliseu"/>
    <iframe title="Terreiro 360 × 740" width="360" height="740" style={{border:'1px solid #aeb8c9'}} src="?frame=1&arena=Terreiro"/>
    <iframe title="Fortaleza 390 × 844" width="390" height="844" style={{border:'1px solid #aeb8c9'}} src="?frame=1&arena=Fortaleza"/>
  </div>
}

