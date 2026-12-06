import { ImageResponse } from 'next/og'
import { verifyProgressShare } from '@/lib/progress-share-token'
import { formatPosition } from '@/lib/format-position'
import { amount } from '@/app/rankings/arena-data'

export const runtime='nodejs'
export async function GET(_request:Request,{params}:{params:Promise<{token:string}>}) {
  const {token}=await params
  const p=verifyProgressShare(token)
  if(!p)return new Response('Partilha indisponível',{status:404})
  return new ImageResponse(
    <div style={{width:'100%',height:'100%',display:'flex',padding:22,background:'linear-gradient(135deg,#102d28,#07151b)',color:'#f8ebce'}}>
      <div style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',border:'3px solid #d5b66e',width:'100%',height:'100%',padding:24,background:'radial-gradient(circle at 50% 25%,#4a4b2a,#102a28 58%,#07151b)'}}>
        <div style={{display:'flex',fontSize:24,letterSpacing:3,color:'#98e2ca',fontWeight:700}}>ACORDA PORTUGAL · DESAFIO NACIONAL</div>
        <div style={{fontWeight:900,fontSize:42,color:'#f7d58d',marginTop:8}}>HALL DA GLÓRIA</div>
        <div style={{fontWeight:800,fontSize:p.name.length>30?36:48,maxWidth:1050,marginTop:14}}>{p.name.length>45?p.name.slice(0,42)+'…':p.name}</div>
        <div style={{fontSize:22,color:'#b3dacc',marginTop:4}}>{p.district||'Portugal'}</div>
        <div style={{display:'flex',alignItems:'baseline',gap:15,marginTop:8}}><span style={{fontSize:80,fontWeight:900,color:'#ffe3a2'}}>{amount(p.xp)}</span><span style={{fontSize:30,fontWeight:700,color:'#b5e8d7'}}>XP · NÍVEL {amount(p.level)}</span></div>
        <div style={{display:'flex',gap:14,marginTop:15}}>
          {[['NACIONAL',p.national],['DISTRITO',p.regional],['DUELOS',p.duels]].map(([label,position])=><div key={String(label)} style={{display:'flex',flexDirection:'column',alignItems:'center',width:255,padding:'12px 8px',border:'1px solid #b7a56a',background:'#0a1c20',borderRadius:8}}><span style={{fontSize:17,fontWeight:700,color:'#b8d7ca'}}>{label}</span><span style={{fontSize:36,fontWeight:900,color:'#f6d68d'}}>{formatPosition(typeof position==='number'?position:undefined)}</span></div>)}
        </div>
        <div style={{display:'flex',fontSize:21,fontWeight:700,color:'#d4eadd',marginTop:18}}>{amount(p.games)} PARTIDAS · {amount(p.wins)} VITÓRIAS 1V1</div>
        <div style={{display:'flex',fontSize:21,fontWeight:700,color:'#efd28f',marginTop:12}}>CONSEGUES SUPERAR-ME? · acordaportugal.pt</div>
      </div>
    </div>,
    {width:1200,height:630,headers:{'Cache-Control':'public, max-age=86400'}}
  )
}
