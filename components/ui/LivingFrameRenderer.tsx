'use client';
import React,{useEffect,useRef} from 'react';
import {getFrameById} from '@/data/frames';
import {cn} from '@/lib/utils';
export interface LivingFrameRendererProps {frameId?:string|null;children:React.ReactNode;className?:string;size?:'xs'|'sm'|'md'|'lg'|'xl';showOrnaments?:boolean}
const TAU=Math.PI*2;
const modes=['inferno_solar','ondas_atlantico','furia_trovao','zero_absoluto','fornalha_magma','nebulosa_estelar','floresta_viva','vazio_abissal','ouro_navegadores','granito_titan','cristal_quantico','cyber_lisboa','plasma_rubro','tempestade_acores','veneno_neon','coroa_imperial','azulejo_ancestral','dragao_lusitano','eclipse_total','sol_eterno'];
function paint(g:CanvasRenderingContext2D,t:number,m:number,a:string,b:string,tier:number,small:boolean){
g.clearRect(0,0,320,320);g.save();g.translate(160,160);
const n=small?12:24+tier*8;
const ring=(r:number,w:number,color:string|CanvasGradient|CanvasPattern)=>{g.beginPath();g.arc(0,0,r,0,TAU);g.lineWidth=w;g.strokeStyle=color;g.stroke();};
const metal=g.createLinearGradient(-90,-100,100,100);metal.addColorStop(0,b);metal.addColorStop(.24,'#10151e');metal.addColorStop(.48,a);metal.addColorStop(.72,'#151820');metal.addColorStop(1,b);
ring(94,18,'#090d15');ring(94,13,metal);ring(101,2,b);ring(86,2,a);
const glow=g.createRadialGradient(0,0,88,0,0,145);glow.addColorStop(0,'transparent');glow.addColorStop(.25,a+'55');glow.addColorStop(1,'transparent');g.fillStyle=glow;g.fillRect(-150,-150,300,300);
function poly(points:number[][],fill:string|CanvasGradient|CanvasPattern,stroke=b){g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=fill;g.fill();g.strokeStyle=stroke;g.lineWidth=1;g.stroke();}
for(let i=0;i<n;i++){
const q=i*TAU/n;const seed=Math.sin(i*127.1+ m*19)*.5+.5;const w=Math.sin(t*3+i*1.7);const h=12+seed*15+w*5+tier*2;
g.save();g.rotate(q+(m===7||m===18?-t*.6:m===5?t*.18:0));g.translate(0,-100);
g.shadowColor=a;g.shadowBlur=small?2:6;
const grad=g.createLinearGradient(0,4,0,-h);grad.addColorStop(0,a);grad.addColorStop(.5,b);grad.addColorStop(1,a+'00');
if([0,4,19].includes(m)){
if(m===4){poly([[-8,4],[-10,-8],[-3,-14],[8,-10],[10,4]],'#24232a',a);}
g.fillStyle=grad;g.beginPath();g.moveTo(-8,3);g.bezierCurveTo(-15,-h*.5,5+w*6,-h*.55,w*8,-h);g.bezierCurveTo(14,-h*.45,12,-4,8,3);g.fill();
}else if([1,13].includes(m)){
g.strokeStyle=grad;g.lineWidth=4+seed*3;g.beginPath();g.moveTo(-12,3);g.quadraticCurveTo(-8,-h,5,-h*.65);g.quadraticCurveTo(15,-h*.5,11,0);g.stroke();g.fillStyle=b;g.beginPath();g.arc(5,-h*.65,2,0,TAU);g.fill();
}else if([2,12].includes(m)){
g.strokeStyle=b;g.lineWidth=1.5+seed;g.beginPath();g.moveTo(-8,3);g.lineTo(3,-h*.4);g.lineTo(-2,-h*.55);g.lineTo(9+w*6,-h);g.stroke();g.beginPath();g.moveTo(3,-h*.4);g.lineTo(13,-h*.55);g.stroke();
}else if([3,9,10].includes(m)){
g.translate(w*2,-(m===9?5+w*4:0));poly([[-8,4],[-10,-h*.4],[0,-h],[9,-h*.35],[7,4]],m===9?'#414650':a);poly([[0,-h],[0,4],[9,-h*.35]],b);poly([[-10,-h*.4],[0,-h],[0,4]],m===9?'#737982':a);
}else if(m===6){
g.strokeStyle='#72503a';g.lineWidth=3;g.beginPath();g.moveTo(0,5);g.quadraticCurveTo(w*8,-h*.4,0,-h);g.stroke();g.fillStyle=a;g.beginPath();g.ellipse(-5,-h*.6,5,11,-.6+w*.2,0,TAU);g.fill();g.fillStyle=b;g.beginPath();g.ellipse(5,-h*.4,4,8,.7,0,TAU);g.fill();
}else if(m===11||m===16){
g.rotate(m===16?w*.12:0);poly([[-7,4],[-7,-h*.65],[0,-h*.85],[7,-h*.65],[7,4]],m===16?'#f4eee0':'#172332',a);g.strokeStyle=m===16?a:b;g.lineWidth=2;g.beginPath();g.moveTo(-5,0);g.lineTo(-5,-h*.4);g.lineTo(4,-h*.4);g.lineTo(4,-h*.7);g.stroke();if(m===16){g.beginPath();g.arc(0,-7,4,0,TAU);g.stroke();}
}else if(m===15||m===8||m===17){
poly([[-8,4],[-8,-h*.4],[-3,-h*.25],[0,-h],[4,-h*.25],[8,-h*.4],[8,4]],metal,b);poly([[-4,-3],[0,-10],[4,-3],[0,1]],m===17?'#d41636':b,a);
}else if(m===14){
g.fillStyle=grad;g.beginPath();g.arc(w*5,-h*.65,4+seed*4,0,TAU);g.fill();g.strokeStyle=b;g.stroke();
}else{
g.strokeStyle=grad;g.lineWidth=m===18?5:3;g.beginPath();g.ellipse(w*4,-h*.4,8,h*.5,.5+w*.3,0,TAU);g.stroke();
}
g.restore();
}
if([5,7,8,10,12,18,19].includes(m)||tier>=3){for(let j=0;j<(tier===4?3:2);j++){g.save();g.rotate(t*(j%2?-.4:.6)+j*1.1);g.strokeStyle=j%2?b:a;g.globalAlpha=.7;g.lineWidth=1.5+j*.5;g.beginPath();g.ellipse(0,0,115+j*8,105-j*10,0,0,Math.PI*1.4);g.stroke();g.restore();}}
if(m===17){g.save();g.rotate(t*.35);g.strokeStyle=metal;g.lineWidth=13;g.beginPath();g.arc(0,0,116,.2,5.5);g.stroke();g.rotate(5.5);g.translate(116,0);poly([[-12,-8],[8,-15],[22,-5],[12,7],[-8,9]],a,b);g.fillStyle=b;g.fillRect(7,-7,4,3);g.restore();}
for(let i=0;i<n;i++){const q=i*TAU/n+t*(i%2?.24:-.18);const phase=(t*.35+i*.618)%1;const r=108+phase*38;g.globalAlpha=(1-phase)*.85;g.fillStyle=i%3?b:a;g.beginPath();g.arc(Math.cos(q)*r,Math.sin(q)*r,small?1:1.2+tier*.35,0,TAU);g.fill();}
g.restore();
}
export function LivingFrameRenderer({frameId,children,className='',size='md',showOrnaments=true}:LivingFrameRendererProps){
const frame=getFrameById(frameId);const ref=useRef<HTMLCanvasElement>(null);const small=size==='xs'||size==='sm';
useEffect(()=>{const canvas=ref.current;if(!canvas||!frame||!showOrnaments)return;const g=canvas.getContext('2d');if(!g)return;const ctx=g;const mode=Math.max(0,modes.indexOf(frame.id.replace(/^frame_/,'')));const tier=Math.max(1,['Raro','Épico','Lendário','Mítico'].indexOf(frame.rarity)+1);let raf=0,last=-100,visible=true;const start=performance.now();const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');const draw=(now:number)=>{raf=0;if(!visible||document.hidden)return;if(now-last>=33){last=now;paint(ctx,reduced.matches?0:(now-start)/1000,mode,frame.accentColor,frame.secondaryColor||'#ffffff',tier,small);}if(!reduced.matches)raf=requestAnimationFrame(draw);};const wake=()=>{if(!raf&&visible&&!document.hidden)raf=requestAnimationFrame(draw);};const obs=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(([e])=>{visible=e.isIntersecting;if(visible)wake();else{cancelAnimationFrame(raf);raf=0;}}):null;obs?.observe(canvas);document.addEventListener('visibilitychange',wake);reduced.addEventListener?.('change',wake);wake();return()=>{cancelAnimationFrame(raf);obs?.disconnect();document.removeEventListener('visibilitychange',wake);reduced.removeEventListener?.('change',wake);};},[frame,small,showOrnaments]);
if (!frame) {
  return <div className={cn('relative w-full h-full overflow-hidden', className, 'rounded-full')}>{children}</div>;
}

// The canvas ring has an inner edge at radius 85 (on a 320px canvas
// displayed at 155%). Extend the circular portrait to radius 88 behind
// the metal so its edge overlaps the ring at every avatar size and DPI.
const portraitInset = `${(100 - (88 * 2 / 320) * 155) / 2}%`;
return (
  <div
    className={cn('relative isolate flex aspect-square w-full h-full items-center justify-center overflow-visible', className, 'rounded-full')}
  >
    <div
      data-avatar-portrait
      className="absolute z-10 rounded-full overflow-hidden bg-slate-950"
      style={{ inset: portraitInset, boxShadow: '0 0 0 1px ' + frame.accentColor + ', 0 0 8px ' + frame.accentColor }}
    >
      {children}
    </div>
    <canvas
      ref={ref}
      width={320}
      height={320}
      aria-hidden="true"
      className="absolute z-20 pointer-events-none"
      style={{ width:'155%', height:'155%', left:'-27.5%', top:'-27.5%', background:'transparent', maxWidth:'none' }}
    />
  </div>
);
}
export default LivingFrameRenderer;
