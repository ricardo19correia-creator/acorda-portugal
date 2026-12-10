'use client';
import React,{useEffect,useRef} from 'react';
import {getFrameById} from '@/data/frames';
import {cn} from '@/lib/utils';
export interface LivingFrameRendererProps {frameId?:string|null;children:React.ReactNode;className?:string;size?:'xs'|'sm'|'md'|'lg'|'xl';showOrnaments?:boolean}
const TAU=Math.PI*2;
const modes=['inferno_solar','ondas_atlantico','furia_trovao','zero_absoluto','fornalha_magma','nebulosa_estelar','floresta_viva','vazio_abissal','ouro_navegadores','granito_titan','cristal_quantico','cyber_lisboa','plasma_rubro','tempestade_acores','veneno_neon','coroa_imperial','azulejo_ancestral','dragao_lusitano','eclipse_total','sol_eterno','maestria_esmeralda','tempestade_real'];

/** Sculpted, layered metallic and crystalline ornaments. The portrait stays unmodified. */
function royal(g:CanvasRenderingContext2D,t:number,m:number,a:string,b:string,small:boolean){
  const arc=(r:number,w:number,c:string|CanvasGradient,s=0,e=TAU)=>{g.beginPath();g.arc(0,0,r,s,e);g.lineWidth=w;g.strokeStyle=c;g.stroke()};
  const shape=(p:number[][],c:string|CanvasGradient,edge?:string)=>{g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=c;g.fill();if(edge){g.lineWidth=.85;g.strokeStyle=edge;g.stroke()}};
  const gradient=(x:number,y:number,xx:number,yy:number,stops:string[])=>{const k=g.createLinearGradient(x,y,xx,yy);stops.forEach((c,i)=>k.addColorStop(i/(stops.length-1),c));return k};
  const metal=gradient(-105,-105,105,100,m===16?['#ffffff','#7f9abb','#f4f8ff','#243e68','#ffffff']:m===18?['#f5c2ff','#372047','#b268e3','#171027','#f5c2ff']:['#fff2bd','#9c571c','#fff0a4','#66330b','#e8b65b']);
  const gem=(w:number,h:number,c:string,light:string)=>{shape([[0,-h],[-w,-h*.35],[-w*.65,3],[0,9],[w*.65,3],[w,-h*.35]],c,light);shape([[0,-h],[-w,-h*.35],[0,-h*.08]],light);shape([[0,-h],[w,-h*.35],[0,-h*.08]],c);shape([[0,-h*.08],[w,-h*.35],[w*.65,3],[0,9]],gradient(0,-h,0,9,[c,'#102038',c]));shape([[0,-h*.08],[-w,-h*.35],[-w*.65,3],[0,9]],gradient(-w,-h,w,9,[light,c,'#102038']));};
  const halo=g.createRadialGradient(0,0,82,0,0,156);halo.addColorStop(0,'transparent');halo.addColorStop(.24,a+'55');halo.addColorStop(.58,a+'22');halo.addColorStop(1,'transparent');g.fillStyle=halo;g.fillRect(-158,-158,316,316);
  arc(94,23,'#070a12');arc(94,18,metal);arc(103,2,b);arc(85,2,b);arc(95,4,a);arc(90,1,'#ffffffaa');
  const count=small?12:24;
  if(m===16){
    for(let i=0;i<12;i++){g.save();g.rotate(i*TAU/12);g.translate(0,-104);g.fillStyle=metal;g.beginPath();g.moveTo(-14,4);g.bezierCurveTo(-31,-10,-14,-22,0,-12);g.bezierCurveTo(14,-22,31,-10,14,4);g.quadraticCurveTo(0,-9,-14,4);g.fill();g.strokeStyle='#e3f2ff';g.lineWidth=1.5;g.stroke();if(i%3===0){g.translate(0,-7);gem(12,21,'#1457bc','#e4f8ff')}else{g.strokeStyle='#28569d';g.lineWidth=2;g.beginPath();g.arc(0,-4,5,0,TAU);g.stroke()}g.restore()}
    for(let i=0;i<4;i++){g.save();g.rotate(i*TAU/4+.4);g.translate(0,-132-Math.sin(t*1.6+i)*5);g.rotate(.75+Math.sin(t+i)*.15);shape([[-8,-8],[8,-8],[8,8],[-8,8]],'#f6f1dc','#7ebdff');g.strokeStyle='#174eac';g.lineWidth=1.5;g.strokeRect(-5,-5,10,10);g.beginPath();g.arc(0,0,3,0,TAU);g.stroke();g.restore()}
  }else if(m===17){
    g.save();g.rotate(Math.sin(t*.8)*.055);g.lineCap='round';arc(109,16,metal,.05,TAU-.35);for(let i=0;i<30;i++){g.save();g.rotate(i*TAU/30);g.translate(0,-110);shape([[-9,7],[-13,-3],[0,-18],[11,-4],[7,7]],metal,'#f8cb74');shape([[0,-16],[11,-4],[0,-1]],'#7d1c13','#ff8a4c');if(i%3===0){g.translate(0,-5);gem(6,13,'#c51128','#ff9b72')}g.restore()}
    g.save();g.translate(11,-110);g.rotate(-.16);shape([[-29,3],[-37,-9],[-21,-12],[-9,-23],[8,-17],[26,-26],[20,-9],[36,-14],[23,1],[9,9],[-18,9]],metal,'#fff0ae');shape([[-24,-2],[-8,-8],[18,-4],[5,4]],'#691815','#ffc978');g.fillStyle='#ff3e23';g.shadowColor='#ff4324';g.shadowBlur=10;g.beginPath();g.ellipse(-10,-8,4,2,-.25,0,TAU);g.fill();g.shadowBlur=0;g.restore();g.restore();
  }else if(m===18){
    g.save();g.rotate(-t*.24);for(let i=0;i<8;i++){g.save();g.rotate(i*TAU/8);g.translate(0,-101);const d=9+Math.sin(t*2+i)*5;shape([[-18,7],[-24,-d],[0,-25-d],[13,-13],[21,7],[0,-4]],gradient(-18,10,20,-28,['#100d26','#6d289e','#dcb2ff','#140e26']),'#af6cfb');g.restore()}g.restore();g.save();g.rotate(t*.32);g.shadowColor='#d66aff';g.shadowBlur=9;arc(108,3,'#da9cff',.2,2.2);arc(114,2,'#a749ff',3.3,5.7);g.restore();
  }else if(m===19){
    for(let i=0;i<16;i++){g.save();g.rotate(i*TAU/16);g.translate(0,-101);const h=(i%2===0?37:22)+Math.sin(t*3+i)*5;g.shadowColor='#ff9f19';g.shadowBlur=7;g.fillStyle=gradient(0,6,0,-h,['#7d2c05','#f9a51f','#fff7ad','#fffbe1']);g.beginPath();g.moveTo(-11,5);g.bezierCurveTo(-18,-h*.25,-2,-h*.65,Math.sin(t*2+i)*6,-h);g.bezierCurveTo(8,-h*.62,18,-h*.2,11,5);g.fill();g.restore()}arc(104,3,'#fff1a1');
  }else{
    for(let i=0;i<12;i++){g.save();g.rotate(i*TAU/12);g.translate(0,-102);const h=(i%3===0?27:18)+Math.sin(t*1.5+i)*2;gem(i%3===0?13:9,h,m===20?'#139c64':'#1644ba',m===20?'#b8ffdc':'#c6ebff');if(m===20){g.rotate(.5);g.translate(15,-13);g.fillStyle=gradient(-7,0,7,-22,['#0f6742','#82ffbd','#d5fff0']);g.beginPath();g.moveTo(0,8);g.quadraticCurveTo(-15,-4,0,-23);g.quadraticCurveTo(12,-5,0,8);g.fill()}g.restore()}
    if(m===21){for(let i=0;i<6;i++){g.save();g.rotate(i*TAU/6+t*.15);g.strokeStyle='#c2eaff';g.shadowColor='#4d88ff';g.shadowBlur=9;g.globalAlpha=.35+.55*Math.pow(Math.sin(t*3+i),2);g.lineWidth=1.7;g.beginPath();g.moveTo(0,-109);g.lineTo(9,-123);g.lineTo(-4,-132);g.lineTo(15,-151);g.stroke();g.restore()}}
  }
  for(let i=0;i<count;i++){const q=i*TAU/count+(i%2?1:-1)*t*.16;const phase=(t*.3+i*.618)%1;const r=115+phase*39;g.globalAlpha=(1-phase)*.82;g.fillStyle=i%3?b:a;g.beginPath();g.arc(Math.cos(q)*r,Math.sin(q)*r,small?1:1.9,0,TAU);g.fill()}
  g.globalAlpha=1;
}


const REFERENCE_FRAMES=['frame_azulejo_ancestral','frame_dragao_lusitano','frame_eclipse_total','frame_sol_eterno','frame_maestria_esmeralda','frame_tempestade_real'];
const TYPE_MODES:Record<string,number>={fire:0,water:1,lightning:2,ice:3,magma:4,cosmic:5,nature:6,void:7,armillary:8,rock:9,crystal:10,cyber:11,plasma:12,storm:13,toxic:14,royal:15,azulejo:16,dragon:17,solar:19};

/** Perspective-projected solid geometry. The face remains fixed; each relic has its own moving mesh. */
function sculptedRelic(g:CanvasRenderingContext2D,t:number,kind:number,a:string,b:string,small:boolean,seed:number){
  const n=small?8:16;
  const light=(hex:string,f:number)=>{
    const v=/^#[0-9a-f]{6}$/i.test(hex)?parseInt(hex.slice(1),16):0xffffff;
    return 'rgb('+[v>>16&255,v>>8&255,v&255].map(c=>Math.round(Math.max(0,Math.min(255,c*f)))).join(',')+')';
  };
  const arc=(r:number,w:number,c:string|CanvasGradient,s=0,e=TAU)=>{g.beginPath();g.arc(0,0,r,s,e);g.lineWidth=w;g.strokeStyle=c;g.stroke()};
  const halo=g.createRadialGradient(0,0,85,0,0,154);halo.addColorStop(0,'transparent');halo.addColorStop(.28,light(a,.7));halo.addColorStop(.58,a+'35');halo.addColorStop(1,'transparent');
  g.save();g.globalAlpha=.5+.12*Math.sin(t*1.8);g.fillStyle=halo;g.fillRect(-155,-155,310,310);g.restore();
  const metal=g.createLinearGradient(-105,-105,105,105);
  metal.addColorStop(0,b);metal.addColorStop(.22,light(a,.35));metal.addColorStop(.43,b);metal.addColorStop(.68,light(a,.48));metal.addColorStop(1,b);
  arc(94,22,'#060910');arc(94,17,metal);arc(85,1.8,b);arc(103,2.1,a);
  // Faces are projected, lit and depth-sorted independently, never baked into a bitmap.
  type V=[number,number,number];
  type Face={p:V[];z:number;color:string;edge:string};
  const faces:Face[]=[];
  const project=(v:V):V=>{const s=340/(340-v[2]);return [v[0]*s,v[1]*s,v[2]]};
  function gem(theta:number,r:number,w:number,h:number,d:number,spin:number,base:string,edge:string,tilt:number){
    const verts:V[]=[[0,-h,0],[-w,0,0],[0,h*.36,0],[w,0,0],[0,-h*.19,d],[0,-h*.19,-d]];
    const world=verts.map(([x,y,z]):V=>{
      const xx=x*Math.cos(spin)+z*Math.sin(spin),zz=-x*Math.sin(spin)+z*Math.cos(spin);
      const yy=y*Math.cos(tilt)-zz*Math.sin(tilt),depth=y*Math.sin(tilt)+zz*Math.cos(tilt);
      return [Math.cos(theta)*r-Math.sin(theta)*xx+Math.cos(theta)*(-yy),Math.sin(theta)*r+Math.cos(theta)*xx+Math.sin(theta)*(-yy),depth];
    });
    const triangles=[[0,1,4],[1,2,4],[2,3,4],[3,0,4],[1,0,5],[2,1,5],[3,2,5],[0,3,5]];
    triangles.forEach((ids,i)=>{
      const p=ids.map(j=>world[j]);const u=p[1].map((x,j)=>x-p[0][j]),v=p[2].map((x,j)=>x-p[0][j]);
      const nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0];
      const l=Math.hypot(nx,ny,nz)||1;
      const shade=.38+.82*Math.abs((nx*-.43+ny*-.55+nz*.71)/l);
      faces.push({p:p.map(project),z:p.reduce((s,q)=>s+q[2],0)/3,color:light(i%3===0?edge:base,shade),edge:light(edge,.65)});
    });
  }
  const drift=t*.45+seed*.013;
  // Distinct silhouettes: orbital mechanism, galaxy, amethyst crown, dragon, solar flare,
  // ceramic petals, emerald leaves, thunder shards and category-specific relics.
  const orbit=(r:number,flatten:number,angle:number,color:string,w:number)=>{
    g.save();g.rotate(angle);g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.ellipse(0,0,r,Math.max(14,r*flatten),0,0,TAU);g.stroke();g.restore();
  };
  if(kind===0||kind===1||kind===8||kind===9){
    for(let j=0;j<3;j++){g.save();g.beginPath();g.arc(0,0,84,0,TAU);g.rect(164,-164,-328,328);g.clip('evenodd');
      orbit(113+j*9,.42+.45*Math.abs(Math.sin(t*.73+j)),drift*(j%2?-1:1)+j*1.05,j%2?a:b,j===0?3.5:1.6);g.restore();}
  }
  if(kind===3||kind===6){
    // A continuous articulated serpent instead of a repeated circle of spikes.
    for(let i=0;i<30;i++){
      const q=drift+i*TAU/32;const r=112+7*Math.sin(q*2+t*1.5);
      gem(q,r,8,i===0?24:12,7,Math.sin(t*2+i*.32)*1.1,i%4===0?b:a,b,.22);
    }
    const q=drift,head=120+7*Math.sin(q*2+t*1.5);
    gem(q,head,17,24,12,t*.65,b,'#fff0bd',.25);
    g.save();g.rotate(q);g.translate(head,0);g.fillStyle='#ff3b32';g.shadowColor='#ff2400';g.shadowBlur=8;g.beginPath();g.arc(3,-5,2.8,0,TAU);g.fill();g.restore();
  }else if(kind===4||kind===7){
    for(let i=0;i<n;i++){
      const q=i*TAU/n+Math.sin(t*.7)*.09;const wave=Math.sin(t*3+i*.72);
      const h=(i%2?17:31)+wave*8;
      g.save();g.rotate(q);g.translate(105,0);const fire=g.createLinearGradient(0,0,h+8,0);fire.addColorStop(0,a);fire.addColorStop(.52,b);fire.addColorStop(1,a+'00');
      g.fillStyle=fire;g.beginPath();g.moveTo(-2,-8);g.bezierCurveTo(h*.58,-18+wave*5,h*.65,8,h+7,wave*13);g.bezierCurveTo(h*.55,16,h*.2,13,-2,8);g.closePath();g.fill();g.restore();
      if(i%2===0)gem(q,108,8,14+wave*3,7,t*.7+i,a,b,.3);
    }
  }else{
    const count=kind===2?10:kind===5?12:kind===10?9:kind===11?7:n;
    for(let i=0;i<count;i++){
      const q=i*TAU/count+(kind===1||kind===8?-drift*.75:kind===2?drift*.17:Math.sin(t*.9)*.08);
      const wave=Math.sin(t*2.35+i*1.35+seed*.01);
      const r=kind===1?116+wave*7:108+wave*(kind===2?9:4);
      const h=(kind===2?28:kind===5?15:kind===10?25:kind===11?34:20)+(i%2?0:8)+wave*4;
      gem(q,r,kind===5?14:kind===10?12:8,h,kind===2?14:9,t*(i%2?-.9:.9)+i*.64,kind===5?(i%2?'#f7f1df':'#2154aa'):a,b,.18+wave*.22);
      if(kind===10){g.save();g.rotate(q);g.translate(112,0);g.rotate(wave*.4);g.fillStyle=light(a,1.3);g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(16,-23,27,-14);g.quadraticCurveTo(18,2,0,0);g.fill();g.restore();}
    }
  }
  faces.sort((u,v)=>u.z-v.z).forEach(f=>{g.beginPath();f.p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=f.color;g.fill();g.strokeStyle=f.edge;g.lineWidth=.55;g.stroke()});
  if(kind===11||kind===12){for(let i=0;i<5;i++){const q=i*TAU/5+t*.27;g.save();g.rotate(q);g.globalAlpha=.25+.75*Math.pow(Math.sin(t*4+i),6);g.strokeStyle=b;g.shadowColor=a;g.shadowBlur=8;g.lineWidth=1.8;g.beginPath();g.moveTo(104,0);g.lineTo(119,7);g.lineTo(126,-5);g.lineTo(145,9);g.stroke();g.restore()}}
  for(let i=0;i<(small?6:15);i++){const life=(t*.42+i*.618)%1,q=i*TAU/15+drift*.35,r=114+life*36;g.save();g.globalAlpha=(1-life)*.8;g.fillStyle=i%2?a:b;g.beginPath();g.arc(Math.cos(q)*r,Math.sin(q)*r,small?1:1.7,0,TAU);g.fill();g.restore()}
}

function paint(g:CanvasRenderingContext2D,t:number,m:number,a:string,b:string,tier:number,small:boolean,identitySeed=0,relic=-1){
g.clearRect(0,0,320,320);g.save();g.translate(160,160);
if(relic>=0){sculptedRelic(g,t,relic,a,b,small,identitySeed);g.restore();return;}
t+=identitySeed*.037;
if(m>=16 && m<=21){royal(g,t,m,a,b,small);g.restore();return;}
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
const frame=getFrameById(frameId);const artIndex=frame?REFERENCE_FRAMES.indexOf(frame.id):-1;const ref=useRef<HTMLCanvasElement>(null);const small=size==='xs'||size==='sm';
useEffect(()=>{const canvas=ref.current;if(!canvas||!frame||!showOrnaments)return;const g=canvas.getContext('2d');if(!g)return;const ctx=g;const index=modes.indexOf(frame.id.replace(/^frame_/,''));const mode=index>=0?index:(TYPE_MODES[frame.type]??10);const journey=/^frame_journey_(100|300|500|700|900)$/.exec(frame.id);const relic=journey?[100,300,500,700,900].indexOf(Number(journey[1])):artIndex>=0?[5,6,8,7,10,11][artIndex]:frame.id.startsWith('frame_mastery_')?([0,5,11,10,7,1,10,8,0,2,2,12,12,11,10,2,5,6,8,7,10,11][mode]??2):-1;const identitySeed=[...frame.id].reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0)%997;const tier=Math.max(1,['Raro','Épico','Lendário','Mítico'].indexOf(frame.rarity)+1);let raf=0,last=-100,visible=true;const start=performance.now();const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');const draw=(now:number)=>{raf=0;if(!visible||document.hidden)return;if(now-last>=33){last=now;paint(ctx,reduced.matches?0:(now-start)/1000,mode,frame.accentColor,frame.secondaryColor||'#ffffff',tier,small,identitySeed,relic);}if(!reduced.matches)raf=requestAnimationFrame(draw);};const wake=()=>{if(!raf&&visible&&!document.hidden)raf=requestAnimationFrame(draw);};const obs=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(([e])=>{visible=e.isIntersecting;if(visible)wake();else{cancelAnimationFrame(raf);raf=0;}}):null;obs?.observe(canvas);document.addEventListener('visibilitychange',wake);reduced.addEventListener?.('change',wake);wake();return()=>{cancelAnimationFrame(raf);obs?.disconnect();document.removeEventListener('visibilitychange',wake);reduced.removeEventListener?.('change',wake);};},[frame,small,showOrnaments,artIndex]);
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
      className="absolute z-30 pointer-events-none"
      style={{ width:'155%', height:'155%', left:'-27.5%', top:'-27.5%', background:'transparent', maxWidth:'none' }}
    />
  </div>
);
}
export default LivingFrameRenderer;
