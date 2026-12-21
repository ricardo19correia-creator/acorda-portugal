import type { CSSProperties } from 'react'
import { amount } from '../app/rankings/arena-data'
import { formatPosition } from './format-position'
import { JOURNEY_MAX, journeyProgress } from './journey'
import type { ProgressShare } from './progress-share'

/** One visual language for the downloadable 4:5 poster and the social link cover. */
export { SHARE_ART_VERSION } from './progress-share-version'
export const GOLD = '#ffdf86'
const MINT = '#65ffc4'
const WHITE = '#f9f8ed'
const MUTED = '#c2d2c8'
export type ShareArtworkAssets = { arena: string; emblem: string; logo: string }
const placer = (left:number,top:number,width:number,height:number):CSSProperties => ({position:'absolute',display:'flex',left,top,width,height})
const goldMetal = 'linear-gradient(110deg,#56f5b5 0%,#c9ff87 58%,#ffda78 100%)'
const panel = 'linear-gradient(140deg,#123b3a,#101f31 48%,#080d19)'
const textSize=(value:string,max:number,ideal:number,minimum=18)=>Math.max(minimum,Math.min(ideal,Math.floor(max/(Math.max(1,Array.from(value).length)*.61))))
const visualWidth=(value:string)=>Array.from(value).reduce((total,c)=>total+(/[WM@%#]/i.test(c)?1.05:/[ilI1 .,'|]/.test(c)?.36:.77),0)
function fittedName(value:string,width:number,ideal:number){
  const chars=Array.from(value)
  if(visualWidth(value)*ideal<=width)return {lines:[value],size:ideal}
  if(chars.length<=30)return {lines:[value],size:Math.min(ideal,Math.floor(width/visualWidth(value)))}
  const middle=Math.floor(chars.length/2)
  let split=middle
  for(let offset=0;offset<=10;offset++){
    if(chars[middle-offset]===' '){split=middle-offset;break}
    if(chars[middle+offset]===' '){split=middle+offset;break}
  }
  const lines=[chars.slice(0,split).join('').trim(),chars.slice(split).join('').trim()]
  return {lines,size:Math.min(ideal,34,Math.floor(width/Math.max(...lines.map(visualWidth))))}
}
const dateLabel=(p:ProgressShare)=>new Date(p.timestamp).toLocaleDateString('pt-PT',{timeZone:'Europe/Lisbon'})
const ranks=(p:ProgressShare)=>[
  {label:'NACIONAL',position:p.national},
  {label:'DISTRITO',position:p.regional},
  {label:'DUELOS 1V1',position:p.duels},
]
export function rankMetal(rank?:number){
  if(rank===1)return {color:'#ffe1a0',edge:'#e6b866',glow:'#554124'}
  if(rank===2)return {color:'#d9e8ef',edge:'#9db5bd',glow:'#273d47'}
  if(rank===3)return {color:'#f5c2a0',edge:'#ba825d',glow:'#47352c'}
  return {color:'#a7e8d2',edge:'#5a907e',glow:'#193b33'}
}
function Plate({label,position,width,height}:{label:string;position?:number;width:number;height:number}){
  const m=rankMetal(position),value=formatPosition(position)
  return <div style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',width,height,border:'1px solid '+m.edge,borderRadius:10,background:'linear-gradient(160deg,'+m.glow+',#0b1021 74%)',padding:8,gap:height>150?10:4,overflow:'hidden'}}>
    <div style={{display:'flex',fontSize:height>150?23:16,fontWeight:800,letterSpacing:1.6,color:MUTED}}>{label}</div>
    <div style={{display:'flex',alignItems:'center',justifyContent:'center',color:m.color,fontWeight:800,fontSize:textSize(value,width-30,height>150?65:43,20),lineHeight:1}}>{value}</div>
    <div style={{display:'flex',color:position?m.color:MUTED,fontWeight:400,fontSize:height>150?17:12,letterSpacing:.5}}>{position?'LUGAR OFICIAL':'POR CONFIRMAR'}</div>
    <div style={{display:'flex',width:width*.46,height:3,background:m.edge,borderRadius:3,opacity:.8,marginTop:4}}/>
  </div>
}
function Frame({width,height}: {width:number;height:number}){
  return <>
    <div style={{...placer(18,18,width-36,height-36),border:'2px solid #cba36c',borderRadius:24}}/>
    <div style={{...placer(28,28,width-56,height-56),border:'1px solid #b0bfa14b',borderRadius:19}}/>
    <div style={{...placer(52,18,width-104,5),background:'linear-gradient(90deg,#2cbe83,#d8d392 46%,#f1bc64 65%,#dd4b53)',borderRadius:3}}/>
    <div style={{...placer(52,height-23,width-104,5),background:'linear-gradient(90deg,#2cbe83,#d8d392 46%,#f1bc64 65%,#dd4b53)',borderRadius:3}}/>
  </>
}
function Brand({assets,wide=false}:{assets:ShareArtworkAssets;wide?:boolean}){
  const size=wide?77:108
  return <div style={{display:'flex',alignItems:'center',gap:wide?14:20}}>
    <img src={assets.logo} width={size} height={size} alt=""/>
    <div style={{display:'flex',flexDirection:'column',gap:4}}>
      <div style={{display:'flex',color:'#f9e3ac',fontSize:wide?26:34,fontWeight:800,letterSpacing:1}}>ACORDA PORTUGAL</div>
      <div style={{display:'flex',color:MINT,fontSize:wide?14:19,fontWeight:800,letterSpacing:wide?2:3}}>DESAFIO NACIONAL</div>
    </div>
  </div>
}

export function ProgressPoster({p,assets}:{p:ProgressShare;assets:ShareArtworkAssets}){
  const xp=amount(p.xp),journey=journeyProgress(p.xp)
  const name=fittedName(p.name,865,76)
  return <div style={{display:'flex',position:'relative',width:1080,height:1350,background:'linear-gradient(150deg,#153f45,#080d1b 58%,#281529)',color:WHITE,overflow:'hidden',fontFamily:'Open Sans'}}>
    <img src={assets.arena} alt="" style={{...placer(0,0,1080,750),objectFit:'cover'}} />
    <div style={{...placer(0,0,1080,750),background:'linear-gradient(180deg,#050b19dd 0%,#06182b22 30%,#06182b55 55%,#080e1b 100%)'}}/>
    <div style={{...placer(0,0,1080,580),background:'linear-gradient(90deg,#070e1bea 0%,#071b29a0 44%,#07181900 83%)'}}/>
    <div style={{...placer(0,150,1080,420),background:'linear-gradient(120deg,#00ff9a22,transparent 42%,#ff3e5822)'}}/>
    <div style={{...placer(0,0,1080,12),background:'linear-gradient(90deg,#29ff9b,#f9df84,#ff4b62)'}}/>
    <div style={{...placer(36,36,1008,1278),border:'1px solid #65ffc440',borderRadius:28}}/>
    <div style={{...placer(55,43,970,108),alignItems:'center',justifyContent:'space-between'}}>
      <Brand assets={assets}/>
      <div style={{display:'flex',alignItems:'center',gap:10,color:MINT,border:'1px solid #78bd9f88',background:'#0a2423',borderRadius:24,padding:'12px 18px',fontSize:19,fontWeight:800,letterSpacing:1}}><div style={{display:'flex',width:12,height:12,background:'#70dfad',borderRadius:6}}/>REGISTO OFICIAL</div>
    </div>
    <img src={assets.emblem} alt="" width={410} height={410} style={{position:'absolute',left:638,top:105}}/>
    <div style={{...placer(64,183,655,232),flexDirection:'column',justifyContent:'center'}}>
      <div style={{display:'flex',fontSize:61,fontWeight:800,color:WHITE,letterSpacing:1,lineHeight:1}}>HALL DA</div>
      <div style={{display:'flex',fontSize:99,fontWeight:800,color:GOLD,letterSpacing:-3,lineHeight:1.06}}>GLÓRIA</div>
      <div style={{display:'flex',color:'#d3c286',fontSize:19,fontWeight:800,letterSpacing:3,marginTop:15}}>A ELITE DE PORTUGAL</div>
    </div>
    <div style={{...placer(60,423,960,164),flexDirection:'column',justifyContent:'center',padding:'8px 26px',borderLeft:'6px solid #65ffc4',borderRadius:8,background:'linear-gradient(100deg,#0b2032ed,#0b142200)'}}>
      <div style={{display:'flex',fontSize:19,color:MINT,fontWeight:800,letterSpacing:2.5}}>IDENTIDADE DO JOGADOR</div>
      <div style={{display:'flex',flexDirection:'column',fontSize:name.size,fontWeight:800,color:WHITE,lineHeight:1.05,marginTop:5}}>{name.lines.map((line,i)=><div key={i} style={{display:'flex'}}>{line}</div>)}</div>
      <div style={{display:'flex',fontSize:textSize(p.district||'Portugal',880,27),color:MUTED,fontWeight:400,marginTop:3}}>{p.district||'Portugal'}</div>
    </div>
    <div style={{...placer(60,596,960,211),borderRadius:10,border:'1px solid #65ffc488',background:panel,padding:'24px 28px',alignItems:'center',gap:12}}>
      <div style={{display:'flex',flexDirection:'column',width:590,justifyContent:'center'}}>
        <div style={{display:'flex',color:MINT,fontSize:23,fontWeight:800,letterSpacing:3}}>XP ACUMULADO</div>
        <div style={{display:'flex',color:GOLD,fontSize:textSize(xp,565,112,36),fontWeight:800,lineHeight:1.2}}>{xp}</div>
      </div>
      <div style={{display:'flex',width:2,height:145,background:'#b6b47155'}}/>
      <div style={{display:'flex',flex:1,flexDirection:'column',alignItems:'center',justifyContent:'center',gap:6}}>
        <div style={{display:'flex',color:MINT,fontSize:19,fontWeight:800,letterSpacing:2}}>JORNADA</div>
        <div style={{display:'flex',alignItems:'baseline',gap:6,color:GOLD,fontSize:60,fontWeight:800}}>{journey.level}<span style={{fontSize:22,color:MUTED,fontWeight:800}}>/{JOURNEY_MAX}</span></div>
        <div style={{display:'flex',color:MUTED,fontSize:22,fontWeight:800}}>PRESTÍGIO {amount(p.level)}</div>
      </div>
    </div>
    <div style={{...placer(60,821,960,29),alignItems:'center',justifyContent:'space-between',color:'#eed098',fontSize:20,fontWeight:800,letterSpacing:2.2}}><span>CLASSIFICAÇÃO</span><span style={{color:MUTED,fontSize:16,letterSpacing:1}}>POSIÇÕES CONFIRMADAS</span></div>
    <div style={{...placer(60,859,960,166),gap:12}}>{ranks(p).map(v=><Plate key={v.label} {...v} width={312} height={166}/>)}</div>
    <div style={{...placer(60,1040,960,98),alignItems:'center',justifyContent:'space-around',background:'#101e31',border:'1px solid #82a89175',borderRadius:14}}>
      {[['PARTIDAS',p.games],['VITÓRIAS 1V1',p.wins]].map(([label,n])=><div key={label} style={{display:'flex',alignItems:'center',gap:12,color:WHITE}}><span style={{fontSize:textSize(amount(Number(n)),230,40,22),fontWeight:800,color:GOLD}}>{amount(Number(n))}</span><span style={{fontSize:19,fontWeight:800,letterSpacing:.8,color:MUTED}}>{label}</span></div>)}
    </div>
    <div style={{...placer(60,1157,960,139),flexDirection:'column',alignItems:'center',justifyContent:'center',gap:6,borderRadius:14,background:goldMetal,color:'#111e1b'}}>
      <div style={{display:'flex',fontSize:42,fontWeight:800,letterSpacing:-.8}}>O PRÓXIMO DESAFIO É TEU.</div>
      <div style={{display:'flex',alignItems:'center',gap:16,fontSize:31,fontWeight:800}}>acordaportugal.pt <span style={{fontSize:22,fontWeight:800}}>· VEM JOGAR</span></div>
      <div style={{display:'flex',fontSize:18,fontWeight:400}}>Progresso em {dateLabel(p)}</div>
    </div>
  </div>
}

export function ProgressLinkCover({p,assets}:{p:ProgressShare;assets:ShareArtworkAssets}){
  const xp=amount(p.xp),journey=journeyProgress(p.xp),name=fittedName(p.name,735,45)
  return <div style={{display:'flex',position:'relative',width:1200,height:630,overflow:'hidden',background:'#080d1b',color:WHITE,fontFamily:'Open Sans'}}>
    <img src={assets.arena} alt="" style={{...placer(0,0,1200,675),objectFit:'cover'}}/>
    <div style={{...placer(0,0,1200,630),background:'linear-gradient(90deg,#070d1bf7 0%,#0b1b30de 47%,#0a1c2033 100%)'}}/>
    <div style={{...placer(0,310,1200,320),background:'linear-gradient(180deg,#0b1c2000,#07191bf8 70%)'}}/>
    <Frame width={1200} height={630}/>
    <div style={{...placer(46,34,1108,77),alignItems:'center',justifyContent:'space-between'}}><Brand assets={assets} wide/><div style={{display:'flex',color:MINT,fontWeight:800,fontSize:17,letterSpacing:1.3,background:'#0c2826',border:'1px solid #7ba58d',borderRadius:20,padding:'8px 15px'}}>REGISTO OFICIAL</div></div>
    <img src={assets.emblem} alt="" width={260} height={260} style={{position:'absolute',left:850,top:110}}/>
    <div style={{...placer(55,126,790,248),flexDirection:'column',gap:5}}>
      <div style={{display:'flex',color:GOLD,fontWeight:800,fontSize:43,letterSpacing:1}}>HALL DA GLÓRIA</div>
      <div style={{display:'flex',flexDirection:'column',color:WHITE,fontSize:name.size,fontWeight:800,lineHeight:1.05}}>{name.lines.map((line,i)=><div key={i} style={{display:'flex'}}>{line}</div>)}</div>
      <div style={{display:'flex',color:MUTED,fontSize:textSize(p.district||'Portugal',770,23),fontWeight:400}}>{p.district||'Portugal'}</div>
      <div style={{display:'flex',alignItems:'baseline',gap:15}}><div style={{display:'flex',color:GOLD,fontSize:textSize(xp,560,73,30),fontWeight:800,lineHeight:1.1}}>{xp}</div><span style={{fontSize:27,color:MINT,fontWeight:800}}>XP</span></div>
      <div style={{display:'flex',color:MINT,letterSpacing:1,fontSize:19,fontWeight:800}}>JORNADA {journey.level}/{JOURNEY_MAX} · PRESTÍGIO {amount(p.level)}</div>
    </div>
    <div style={{...placer(46,390,1108,122),gap:10}}>{ranks(p).map(v=><Plate key={v.label} {...v} width={257} height={122}/>)}<div style={{display:'flex',width:307,height:122,padding:'14px 18px',flexDirection:'column',justifyContent:'center',gap:9,background:panel,border:'1px solid #8eae98',borderRadius:15}}>{[['PARTIDAS',p.games],['VITÓRIAS 1V1',p.wins]].map(([label,n])=><div key={label} style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,color:MUTED,fontSize:16,fontWeight:800}}><span>{label}</span><span style={{color:GOLD,fontSize:textSize(amount(Number(n)),120,28,15),fontWeight:800}}>{amount(Number(n))}</span></div>)}</div></div>
    <div style={{...placer(46,522,1108,62),alignItems:'center',justifyContent:'space-between',padding:'0 24px',borderRadius:13,background:goldMetal,color:'#12201b'}}><span style={{fontSize:28,fontWeight:800}}>O PRÓXIMO DESAFIO É TEU.</span><span style={{fontSize:26,fontWeight:800}}>acordaportugal.pt</span></div>
    <div style={{...placer(50,588,1100,16),justifyContent:'center',color:'#b8cdbf',fontSize:12,fontWeight:400}}>Progresso em {dateLabel(p)}</div>
  </div>
}
