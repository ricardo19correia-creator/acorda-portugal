import { amount } from '../app/rankings/arena-data'
import { formatPosition } from './format-position'
import type { ProgressShare } from './progress-share'

/** 1080 x 1350 social graphic. Same-origin assets only; no uploaded avatar,
 * email, account ID, balance or authentication state ever leave the game. */
export async function renderProgressCard(p: ProgressShare): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = 1080; canvas.height = 1350
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Imagem indisponível')
  const ctx: CanvasRenderingContext2D = context
  const W = canvas.width, H = canvas.height
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#081d1c'); bg.addColorStop(.52, '#102b29'); bg.addColorStop(1, '#071014')
  ctx.fillStyle = bg; ctx.fillRect(0,0,W,H)
  const light = ctx.createRadialGradient(540,335,0,540,335,650)
  light.addColorStop(0,'#b592473c');light.addColorStop(1,'#b5924700')
  ctx.fillStyle=light;ctx.fillRect(0,0,W,H)
  ctx.strokeStyle='#cfae6c19';ctx.lineWidth=2
  for(let i=-H;i<W;i+=90){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i+H,H);ctx.stroke()}
  const border=ctx.createLinearGradient(0,0,W,H)
  border.addColorStop(0,'#85e8b3');border.addColorStop(.32,'#f8e0a1');border.addColorStop(.7,'#ad773a');border.addColorStop(1,'#c24e37')
  ctx.lineWidth=5;ctx.strokeStyle=border;ctx.strokeRect(30,30,W-60,H-60)
  ctx.lineWidth=1;ctx.strokeStyle='#e7c88c49';ctx.strokeRect(44,44,W-88,H-88)
  function label(text:string,y:number,size:number,color='#f7f0db',weight=700,max=900) {
    ctx.font=`${weight} ${size}px system-ui, sans-serif`;ctx.fillStyle=color;ctx.textAlign='center'
    ctx.fillText(text, W/2, y, max)
  }
  // Draw the official logo if loaded, but the graphic remains complete offline.
  try {
    const logo=new Image()
    logo.src='/logo-oficial.png'
    await Promise.race([logo.decode(),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Logo timeout')),1500))])
    const scale=Math.min(195/logo.width,195/logo.height)
    ctx.drawImage(logo,(W-logo.width*scale)/2,70,logo.width*scale,logo.height*scale)
  } catch { label('ACORDA PORTUGAL',175,56,'#f3d288',900) }
  label('DESAFIO NACIONAL',291,28,'#a8e8d2',800)
  label('HALL DA GLÓRIA',375,66,'#f4d38b',900)
  label(p.name,470,61,'#fff9e9',900)
  label(p.district || 'PORTUGAL',519,30,'#abd9c7',700)
  label(amount(p.xp),684,120,'#ffe0a2',900)
  label(`XP ACUMULADO  •  NÍVEL ${amount(p.level)}`,741,36,'#a3ead2',800)
  const stats = [
    {label:'NACIONAL', value:formatPosition(p.national)},
    {label:'DISTRITO', value:formatPosition(p.regional)},
    {label:'DUELOS', value:formatPosition(p.duels)},
  ]
  stats.forEach((v,i)=>{
    const x=75+i*314
    ctx.fillStyle='#061718b0';ctx.fillRect(x,815,302,161)
    ctx.strokeStyle='#d5bc7577';ctx.lineWidth=2;ctx.strokeRect(x,815,302,161)
    ctx.textAlign='center';ctx.font='800 24px system-ui, sans-serif';ctx.fillStyle='#a1ccbd';ctx.fillText(v.label,x+151,862,280)
    ctx.font='900 58px system-ui, sans-serif';ctx.fillStyle=i===0?'#ffe0a2':'#a3ead2';ctx.fillText(v.value,x+151,940,280)
  })
  label(`${amount(p.games)} PARTIDAS  •  ${amount(p.wins)} VITÓRIAS 1V1`,1050,29,'#cfe6da',800)
  label('CONSEGUES SUPERAR-ME?',1142,42,'#f6d996',900)
  label('acordaportugal.pt',1200,36,'#ffffff',700)
  label(`Progresso em ${new Date(p.timestamp).toLocaleDateString('pt-PT',{timeZone:'Europe/Lisbon'})}`,1260,24,'#96b1a6',500)
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Imagem indisponível')),'image/png'))
}
