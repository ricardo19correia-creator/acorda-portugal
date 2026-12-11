'use client'
import {useEffect,useRef,useState} from 'react'
import type {PresenterMoment} from '@/lib/presenter'

// Original concept art extracted from the approved royal studio design.
// This is an articulated textured relief, not a fully rigged volumetric human.
const ART='data:image/webp;base64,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'
type Props={mouth:number;speaking:boolean;reduced:boolean;moment:PresenterMoment}
const vertex=`
attribute vec2 a_uv;
uniform vec2 u_fit;
uniform float u_time,u_mouth,u_blink,u_mood,u_speaking;
varying vec2 v_uv;
float bump(vec2 p,vec2 c,vec2 w){vec2 d=(p-c)/w;return exp(-dot(d,d));}
void main(){
 vec2 uv=a_uv;
 float face=bump(uv,vec2(.53,.32),vec2(.18,.27));
 float lip=bump(uv,vec2(.557,.425),vec2(.073,.055));
 float eye=bump(uv,vec2(.50,.29),vec2(.046,.025))+bump(uv,vec2(.61,.267),vec2(.042,.025));
 float hand=bump(uv,vec2(.33,.72),vec2(.16,.18));
 float depth=.21*face+.16*hand+.08*bump(uv,vec2(.5,.8),vec2(.42,.27));
 vec2 p=uv;
 p.y+=(uv.y-.425)*lip*(u_mouth*.9-.32);
 p.y-=(uv.y-.28)*eye*u_blink*.80;
 p.y-=lip*u_mood*.009;
 p.x+=hand*sin(u_time*1.7)*.012*(.2+.8*u_speaking);
 p.y+=hand*sin(u_time*1.45)*.014*(.25+.75*u_speaking);
 p.x+=face*sin(u_time*.9)*.012;
 p.y+=face*sin(u_time*1.15)*.007;
 vec3 q=vec3((p.x-.5)*2.,(.5-p.y)*2.,depth);
 float yaw=sin(u_time*.75)*.045, pitch=sin(u_time*.6)*.023;
 q=vec3(q.x*cos(yaw)+q.z*sin(yaw),q.y,q.z*cos(yaw)-q.x*sin(yaw));
 q=vec3(q.x,q.y*cos(pitch)-q.z*sin(pitch),q.z*cos(pitch)+q.y*sin(pitch));
 gl_Position=vec4(q.xy*u_fit,q.z*.5,1.0);v_uv=uv;
}`
const fragment=`
precision mediump float;
uniform sampler2D u_art;
varying vec2 v_uv;
void main(){
 vec3 c=texture2D(u_art,v_uv).rgb;
 // Remove the studio-green matte, with soft edges instead of an oval photo.
 float key=clamp(1.0-length(c-vec3(.0196,.1412,.1137))*9.5,0.0,1.0);
 float a=1.0-smoothstep(.35,.91,key);
 a*=smoothstep(0.,.025,v_uv.y);
 gl_FragColor=vec4(c,a);
}`
function compile(gl:WebGLRenderingContext,type:number,src:string){const s=gl.createShader(type);if(!s)throw Error('shader');gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const m=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(m||'shader')};return s}
function makeMesh(){const data:number[]=[],idx:number[]=[];const x=48,y=36;for(let j=0;j<=y;j++)for(let i=0;i<=x;i++)data.push(i/x,j/y);for(let j=0;j<y;j++)for(let i=0;i<x;i++){const a=j*(x+1)+i,b=a+x+1;idx.push(a,b,a+1,b,b+1,a+1)}return {data:new Float32Array(data),idx:new Uint16Array(idx)}}
const box={position:'absolute' as const,inset:0,width:'100%',height:'100%',pointerEvents:'none' as const}
export function AfonsoRoyal3D(props:Props){
 const primary=useRef<HTMLCanvasElement>(null),fallback=useRef<HTMLCanvasElement>(null),motion=useRef(props)
 motion.current=props
 const [mode,setMode]=useState<'loading'|'relief'|'canvas'>('loading')
 useEffect(()=>{
  let dead=false,raf=0,then=0,start=performance.now(),jaw=0
  let cleanup=()=>{},redraw:(time:number)=>void=()=>{}
  const art=new Image()
  const resize=(c:HTMLCanvasElement)=>{const rect=c.getBoundingClientRect(),d=Math.min(window.devicePixelRatio||1,2),w=Math.max(2,Math.round(rect.width*d)),h=Math.max(2,Math.round(rect.height*d));if(c.width!==w)c.width=w;if(c.height!==h)c.height=h;return {w,h}}
  const state=(now:number)=>{const m=motion.current,t=m.reduced?0:(now-start)/1000;const mood=m.moment==='correct'||m.moment==='win'?1:m.moment==='wrong'||m.moment==='loss'||m.moment==='timeout'?-1:0;jaw=m.reduced||!m.speaking?0:jaw*.55+Math.min(1,Math.max(0,m.mouth))*.45;return {t,jaw,mood,blink:m.reduced?0:Math.max(0,1-Math.abs(t%4.5-4.1)/.11),speaking:m.speaking&&!m.reduced?1:0}}
  const animate=(now:number)=>{raf=0;if(dead||document.hidden)return;if(now-then>=33){then=now;redraw(now)}raf=requestAnimationFrame(animate)}
  const wake=()=>{if(!dead&&!raf&&!document.hidden)raf=requestAnimationFrame(animate)}
  function useCanvas(){
   const c=fallback.current,ctx=c?.getContext('2d');if(!c||!ctx)return
   // The same artwork on Android without WebGL: per-row facial deformation,
   // breathing, eye blinks and a separately weighted jaw, not the old cartoon.
   redraw=now=>{
    const {w,h}=resize(c),m=state(now),ratio=art.width/art.height,dh=Math.min(h*1.06,w/ratio*1.21),dw=dh*ratio
    ctx.clearRect(0,0,w,h);ctx.save();ctx.translate(w*.50,h*.51+Math.sin(m.t*1.2)*h*.008);ctx.rotate(Math.sin(m.t*.8)*.015+m.mood*.01);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high'
    const left=-dw*.5,top=-dh*.5,ih=art.height,iw=art.width
    for(let i=0;i<ih;i+=2){const y=(i+1)/ih;const mouthWeight=Math.exp(-(((y-.425)/.055)**2)),blinkWeight=Math.exp(-(((y-.28)/.024)**2));const shift=mouthWeight*(y-.425)*m.jaw*dh*.75-blinkWeight*(y-.28)*m.blink*dh*.78;ctx.drawImage(art,0,i,iw,Math.min(2,ih-i),left,top+i/ih*dh+shift,dw,Math.min(2,ih-i)/ih*dh+1.6)}
    ctx.restore()
   }
   setMode('canvas');redraw(performance.now());wake()
  }
  function useRelief(){
   const c=primary.current;if(!c)return false
   let gl:WebGLRenderingContext|null=null
   try{gl=c.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,powerPreference:'default'})}catch{}
   if(!gl)return false
   const g=gl
   let vs:WebGLShader|null=null,fs:WebGLShader|null=null,p:WebGLProgram|null=null,b:WebGLBuffer|null=null,e:WebGLBuffer|null=null,tex:WebGLTexture|null=null
   const dispose=()=>{g.deleteTexture(tex);g.deleteBuffer(b);g.deleteBuffer(e);g.deleteProgram(p);g.deleteShader(vs);g.deleteShader(fs)}
   try{
    vs=compile(g,g.VERTEX_SHADER,vertex);fs=compile(g,g.FRAGMENT_SHADER,fragment);p=g.createProgram();if(!p)throw Error('program');g.attachShader(p,vs);g.attachShader(p,fs);g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p)||'link');g.useProgram(p)
    const mesh=makeMesh();b=g.createBuffer();e=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,b);g.bufferData(g.ARRAY_BUFFER,mesh.data,g.STATIC_DRAW);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,e);g.bufferData(g.ELEMENT_ARRAY_BUFFER,mesh.idx,g.STATIC_DRAW)
    const attr=g.getAttribLocation(p,'a_uv');g.enableVertexAttribArray(attr);g.vertexAttribPointer(attr,2,g.FLOAT,false,0,0)
    tex=g.createTexture();g.bindTexture(g.TEXTURE_2D,tex);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,art);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR)
    const u=(n:string)=>g.getUniformLocation(p!,n),fit=u('u_fit'),time=u('u_time'),mouth=u('u_mouth'),blink=u('u_blink'),mood=u('u_mood'),speaking=u('u_speaking')
    g.uniform1i(u('u_art'),0);g.clearColor(0,0,0,0)
    redraw=now=>{if(g.isContextLost())return;const {w,h}=resize(c),m=state(now),ratio=art.width/art.height,dh=Math.min(h*1.06,w/ratio*1.21);g.viewport(0,0,w,h);g.clear(g.COLOR_BUFFER_BIT);g.uniform2f(fit,dh*ratio/w,dh/h);g.uniform1f(time,m.t);g.uniform1f(mouth,m.jaw);g.uniform1f(blink,m.blink);g.uniform1f(mood,m.mood);g.uniform1f(speaking,m.speaking);g.drawElements(g.TRIANGLES,mesh.idx.length,g.UNSIGNED_SHORT,0)}
    const lost=(event:Event)=>{event.preventDefault();useCanvas()}
    c.addEventListener('webglcontextlost',lost)
    cleanup=()=>{c.removeEventListener('webglcontextlost',lost);dispose()}
    redraw(performance.now());setMode('relief');wake();return true
   }catch{dispose();return false}
  }
  art.onload=()=>{if(dead)return;if(!useRelief())useCanvas()}
  art.src=ART
  document.addEventListener('visibilitychange',wake)
  return()=>{dead=true;cancelAnimationFrame(raf);art.onload=null;document.removeEventListener('visibilitychange',wake);cleanup()}
 },[])
 return <><canvas ref={primary} aria-hidden="true" data-renderer="textured-3d-relief" style={{...box,opacity:mode==='relief'?1:0}}/><canvas ref={fallback} aria-hidden="true" data-renderer="animated-canvas" style={{...box,opacity:mode==='canvas'?1:0,maskImage:'linear-gradient(90deg,#000 86%,transparent)'}}/></>
}
