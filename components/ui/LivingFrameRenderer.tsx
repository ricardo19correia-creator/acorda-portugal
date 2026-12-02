'use client';
import React,{useEffect,useRef} from 'react';
import {getFrameById} from '@/data/frames';
import {cn} from '@/lib/utils';
export interface LivingFrameRendererProps {frameId?:string|null;children:React.ReactNode;className?:string;size?:'xs'|'sm'|'md'|'lg'|'xl';showOrnaments?:boolean}
const vertex='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const fragment=`
precision mediump float;
uniform vec2 res; uniform float time,tier,kind; uniform vec3 a,b;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return noise(p)*.55+noise(p*2.03)*.28+noise(p*4.07)*.12;}
void main(){
vec2 p=(gl_FragCoord.xy/res-.5)*2.; float r=length(p),ang=atan(p.y,p.x);
float t=time; float n=fb(vec2(cos(ang)*5.,sin(ang)*5.)+vec2(t*.4,-t*.7));
float wave=sin(ang*9.-t*3.+n*5.);
float rad=.57+.018*wave;
float d=r-rad; float tube=.085;
float z=sqrt(max(0.,tube*tube-d*d))/tube;
vec3 normal=normalize(vec3(p/max(r,.001)*d/tube,z));
vec3 light=normalize(vec3(cos(t*.7),sin(t*.7),1.4));
float diff=max(0.,dot(normal,light));float spec=pow(max(0.,dot(reflect(-light,normal),vec3(0,0,1))),24.);
float metal=1.-smoothstep(tube-.012,tube+.006,abs(d));
vec3 col=mix(a*.18,b,diff*.8)*metal+vec3(spec)*metal;
float alpha=metal;
float flow=fb(vec2(ang*5.-t*1.6,r*15.-t*2.));
float extent=.10+tier*.025;
float energy=0.;
if(kind<1.5){float flame=extent*(.35+.85*flow+.25*wave);energy=(1.-smoothstep(flame*.45,flame,max(d-.045,0.)))*smoothstep(.015,.07,d);col+=mix(a,b,pow(flow,3.))*energy*1.6;}
else if(kind<2.5){float facet=abs(sin(ang*13.+t*.4));float shard=extent*(.25+.75*facet);energy=(1.-smoothstep(shard-.018,shard,d))*smoothstep(.035,.07,d);col+=mix(a,b,step(.6,fract(ang*9.+r*13.)))*energy*(.5+.6*diff);}
else if(kind<3.5){float bolt=abs(d-.11-.035*sin(ang*19.+t*4.)-.025*(flow-.5));energy=exp(-bolt*95.)*(.55+.45*wave);col+=mix(a,b,.8)*energy*1.8;}
else if(kind<4.5){float crest=.09+.05*sin(ang*7.-t*3.);energy=exp(-abs(d-crest)*35.)*(.4+.6*flow);col+=mix(a,b,flow)*energy;}
else {float orbit=.12+.035*sin(ang*5.-t*2.);energy=exp(-abs(d-orbit)*45.)*(.4+.6*flow);col+=mix(a,b,flow)*energy*1.3;}
alpha=max(alpha,energy);
float glow=exp(-abs(d)*13.)*.25;col+=a*glow;alpha=max(alpha,glow);
for(int i=0;i<3;i++){float k=float(i);if(k<tier-1.){float rr=.77+k*.065+.025*sin(ang*3.+t*(1.+k*.3));float arc=exp(-abs(r-rr)*100.)*pow(.5+.5*cos(ang*(3.+k)+t*(2.+k)),5.);col+=mix(a,b,.65)*arc;alpha=max(alpha,arc);}}
float sector=floor((ang+t*.35)*18.);float seed=hash(vec2(sector,kind));float pa=fract((ang+t*.35)*18.)-.5;float pr=r-(.72+seed*.19+.035*sin(t*2.+seed*20.));float spark=exp(-length(vec2(pa*.11,pr))*150.)*step(.28,seed);col+=b*spark;alpha=max(alpha,spark);
gl_FragColor=vec4(clamp(col,0.,1.),clamp(alpha,0.,1.));
}`;
function rgb(s:string){const n=parseInt(s.replace('#',''),16);return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];}
export function LivingFrameRenderer({frameId,children,className='',size='md',showOrnaments=true}:LivingFrameRendererProps){
const frame=getFrameById(frameId);const ref=useRef<HTMLCanvasElement>(null);
const [ready,setReady]=React.useState(false);
useEffect(()=>{
setReady(false);const canvas=ref.current;if(!canvas||!frame||!showOrnaments)return;
let gl: WebGLRenderingContext|null; try { gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:false,antialias:false}); } catch { return; } if(!gl)return;
const lost=(e:Event)=>{e.preventDefault();setReady(false);};canvas.addEventListener('webglcontextlost',lost,{once:true});
const compile=(type:number,source:string)=>{const s=gl.createShader(type);if(!s)return null;gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);return null;}return s;};
const vs=compile(gl.VERTEX_SHADER,vertex),fs=compile(gl.FRAGMENT_SHADER,fragment);if(!vs||!fs){if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs);return;}
const prog=gl.createProgram();if(!prog)return;gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){gl.deleteProgram(prog);gl.deleteShader(vs);gl.deleteShader(fs);return;}
gl.useProgram(prog);const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);const loc=gl.getAttribLocation(prog,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
const u=(s:string)=>gl.getUniformLocation(prog,s);
gl.uniform3fv(u('a'),rgb(frame.accentColor));gl.uniform3fv(u('b'),rgb(frame.secondaryColor||'#ffffff'));gl.uniform1f(u('tier'),['Raro','Épico','Lendário','Mítico'].indexOf(frame.rarity)+1);
const types=[['fire','magma','solar'],['ice','crystal','rock'],['lightning','plasma'],['water','storm']];const k=types.findIndex(x=>x.includes(frame.type));gl.uniform1f(u('kind'),k<0?5:k+1);
let raf=0,visible=true,last=0;const start=performance.now();const timeLoc=u('time'),resLoc=u('res');const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
const draw=(now:number)=>{raf=0;if(!visible||document.hidden||gl.isContextLost())return;if(now-last>=30||last===0){last=now;const side=Math.max(32,Math.min(384,Math.round(canvas.clientWidth*Math.min(devicePixelRatio,1.5))));if(canvas.width!==side||canvas.height!==side){canvas.width=side;canvas.height=side;}gl.viewport(0,0,side,side);gl.uniform2f(resLoc,side,side);gl.uniform1f(timeLoc,reduced.matches?0:(now-start)/1000);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);if(gl.getError()===gl.NO_ERROR&&!gl.isContextLost())setReady(true);else setReady(false);}if(!reduced.matches)raf=requestAnimationFrame(draw);};
const wake=()=>{if(!raf&&visible&&!document.hidden)raf=requestAnimationFrame(draw);};const observer=new IntersectionObserver(([e])=>{visible=e.isIntersecting;if(visible)wake();else if(raf){cancelAnimationFrame(raf);raf=0;}});observer.observe(canvas);document.addEventListener('visibilitychange',wake);reduced.addEventListener('change',wake);wake();
return()=>{cancelAnimationFrame(raf);observer.disconnect();canvas.removeEventListener('webglcontextlost',lost);document.removeEventListener('visibilitychange',wake);reduced.removeEventListener('change',wake);gl.deleteBuffer(buf);gl.deleteProgram(prog);gl.deleteShader(vs);gl.deleteShader(fs);};
},[frame,showOrnaments]);
if(!frame)return <div className={cn('relative w-full h-full rounded-[inherit] overflow-hidden',className)}>{children}</div>;
return <div className={cn('relative isolate flex aspect-square w-full h-full items-center justify-center overflow-visible',className)} style={{padding:'13%'}}>
<div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[30%]" style={{border:'4px solid '+frame.accentColor,boxShadow:'0 0 12px '+frame.accentColor,overflow:'hidden'}}>
<div style={{position:'absolute',inset:'-50%',background:'conic-gradient(transparent,'+frame.accentColor+',transparent,'+(frame.secondaryColor||'#fff')+',transparent)',animation:'frameSafeOrbit 3s linear infinite'}}/>
<div style={{position:'absolute',inset:'8%',background:'#101522',borderRadius:'30%'}}/>
</div><style>{'@keyframes frameSafeOrbit{to{transform:rotate(360deg)}} @media(prefers-reduced-motion:reduce){[style*="frameSafeOrbit"]{animation:none!important}}'}</style>
<canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute max-w-none" style={{width:'150%',height:'150%',left:'-25%',top:'-25%',visibility:ready?'visible':'hidden'}}/>
<div className="relative z-10 w-full h-full rounded-[22%] overflow-hidden">{children}</div></div>;
}
export default LivingFrameRenderer;
