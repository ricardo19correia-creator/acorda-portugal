'use client'
import {useEffect,useRef,useState} from 'react'
import type {TitleArt} from '@/lib/title-art'
type V=[number,number,number]
type Mesh={v:WebGLBuffer|null;i:WebGLBuffer|null;n:number}
const vertex=`attribute vec3 p,n;uniform vec3 pos,scale,rot;uniform float aspect;varying vec3 N,P;
vec3 R(vec3 p,vec3 r){float c=cos(r.x),s=sin(r.x);p=vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);c=cos(r.y);s=sin(r.y);p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);c=cos(r.z);s=sin(r.z);return vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);}
void main(){P=R(p*scale,rot)+pos;N=normalize(R(n/scale,rot));float z=3.9-P.z;gl_Position=vec4(P.x*3.4/aspect,P.y*3.4,z*.66-1.6,z);}`
const fragment=`precision mediump float;uniform vec3 color,accent;uniform float metal,glow,time;varying vec3 N,P;
void main(){vec3 n=normalize(N),l=normalize(vec3(-.5,.9,1.3)),v=normalize(vec3(0.,0.,3.9)-P);float d=max(dot(n,l),0.),rim=pow(1.-max(dot(n,v),0.),3.),sp=pow(max(dot(n,normalize(l+v)),0.),mix(24.,80.,metal));float sweep=pow(max(0.,sin(P.x*3.+P.y*4.-time*2.)),12.);vec3 c=color*(.24+.75*d)+vec3(1.,.91,.73)*sp*(.3+metal*.9)+accent*rim*.53+color*glow+accent*sweep*.10*metal;gl_FragColor=vec4(clamp(c,0.,1.),1.);}`
const gold:V=[.82,.48,.12],pale:V=[1,.79,.38],steel:V=[.58,.73,.81],obsidian:V=[.045,.065,.09],red:V=[.62,.055,.038],white:V=[.92,.94,1],zero:V=[0,0,0]
function rgb(seed:number):V{const h=(seed%360)/60,c=.88,x=c*(1-Math.abs(h%2-1));const v=h<1?[c,x,0]:h<2?[x,c,0]:h<3?[0,c,x]:h<4?[0,x,c]:h<5?[x,0,c]:[c,0,x];return v.map(n=>n+.09) as V}
function compile(g:WebGLRenderingContext,t:number,src:string){const s=g.createShader(t);if(!s)throw Error('shader');g.shaderSource(s,src);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS)){g.deleteShader(s);throw Error('shader')};return s}
function mesh(g:WebGLRenderingContext,rows:number,cols:number,fn:(v:number,u:number)=>[V,V]):Mesh{
 const a:number[]=[],ix:number[]=[];for(let j=0;j<=rows;j++)for(let k=0;k<=cols;k++){const [p,n]=fn(j/rows,k/cols);a.push(...p,...n)}
 for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){const q=j*(cols+1)+k,r=q+cols+1;ix.push(q,r,q+1,r,r+1,q+1)}
 const v=g.createBuffer(),i=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,v);g.bufferData(g.ARRAY_BUFFER,new Float32Array(a),g.STATIC_DRAW);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,i);g.bufferData(g.ELEMENT_ARRAY_BUFFER,new Uint16Array(ix),g.STATIC_DRAW);return {v,i,n:ix.length}
}
function orb(g:WebGLRenderingContext,faceted=false){return mesh(g,faceted?5:18,faceted?6:24,(v,u)=>{const a=v*Math.PI,b=u*Math.PI*2,p:V=[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];return [p,p]})}
function ring(g:WebGLRenderingContext){return mesh(g,8,36,(v,u)=>{const a=u*6.283185,b=v*6.283185,r=1+.075*Math.cos(b);return [[r*Math.cos(a),r*Math.sin(a),.075*Math.sin(b)],[Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b)]]})}
function prism(g:WebGLRenderingContext,sides:number){const verts:number[]=[],ix:number[]=[];const push=(p:V,n:V)=>{verts.push(...p,...n);return verts.length/6-1};for(let k=0;k<sides;k++){const a=(k+.5)*Math.PI*2/sides,b=(k+1.5)*Math.PI*2/sides;const p:V=[Math.cos(a),Math.sin(a),1],q:V=[Math.cos(b),Math.sin(b),1];for(const z of [-1,1]){const n:V=[0,0,z];const j=push([0,0,z],n);push([p[0],p[1],z],n);push([q[0],q[1],z],n);ix.push(j,j+1,j+2)}const n:V=[Math.cos((a+b)/2),Math.sin((a+b)/2),0];const j=push(p,n);push(q,n);push([q[0],q[1],-1],n);push([p[0],p[1],-1],n);ix.push(j,j+1,j+2,j,j+2,j+3)}
 const v=g.createBuffer(),i=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,v);g.bufferData(g.ARRAY_BUFFER,new Float32Array(verts),g.STATIC_DRAW);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,i);g.bufferData(g.ELEMENT_ARRAY_BUFFER,new Uint16Array(ix),g.STATIC_DRAW);return {v,i,n:ix.length}
}
export function TitleRelicScene({art,reduced}:{art:TitleArt;reduced:boolean}){
 const ref=useRef<HTMLCanvasElement>(null),[ready,setReady]=useState(false)
 const motion=useRef(reduced);motion.current=reduced
 useEffect(()=>{
  const canvas=ref.current;if(!canvas)return
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,powerPreference:'low-power'});if(!gl)return
  let frame=0,dead=false,last=0,program:WebGLProgram|null=null,vs:WebGLShader|null=null,fs:WebGLShader|null=null;const meshes:Mesh[]=[]
  const stop=()=>{cancelAnimationFrame(frame);frame=0};const lost=(e:Event)=>{e.preventDefault();stop();setReady(false)}
  canvas.addEventListener('webglcontextlost',lost)
  try{
   vs=compile(gl,gl.VERTEX_SHADER,vertex);fs=compile(gl,gl.FRAGMENT_SHADER,fragment);program=gl.createProgram();if(!program)throw Error('program');gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('link');gl.useProgram(program)
   const ball=orb(gl),gem=orb(gl,true),torus=ring(gl),box=prism(gl,4),hex=prism(gl,6),tri=prism(gl,3),disc=prism(gl,24);meshes.push(ball,gem,torus,box,hex,tri,disc)
   const p=gl.getAttribLocation(program,'p'),n=gl.getAttribLocation(program,'n'),u=Object.fromEntries(['pos','scale','rot','aspect','color','accent','metal','glow','time'].map(k=>[k,gl.getUniformLocation(program!,k)]))
   const accent=art.motif==='phoenix'?[1,.18,.025] as V:art.motif==='swords'?[.12,.8,.55] as V:rgb(art.seed),material=art.tier>=3?gold:art.tier===2?accent:steel
   gl.clearColor(0,0,0,0);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE)
   let active:Mesh|null=null
   const D=(m:Mesh,pos:V,s:V,c:V,rot:V=zero,metal=.75,glow=0)=>{if(active!==m){active=m;gl.bindBuffer(gl.ARRAY_BUFFER,m.v);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.i);gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(n);gl.vertexAttribPointer(n,3,gl.FLOAT,false,24,12)}gl.uniform3fv(u.pos,pos);gl.uniform3fv(u.scale,s);gl.uniform3fv(u.rot,rot);gl.uniform3fv(u.color,c);gl.uniform1f(u.metal,metal);gl.uniform1f(u.glow,glow);gl.drawElements(gl.TRIANGLES,m.n,gl.UNSIGNED_SHORT,0)}
   const start=performance.now(),variant=art.variant,tier=art.tier
   function render(now:number){
    frame=0;if(dead||document.hidden||gl!.isContextLost())return
    if(now-last<33){frame=requestAnimationFrame(render);return};last=now
    const t=motion.current?0:(now-start)/1000,phase=art.seed%100/37,turn=Math.sin(t*.72+phase)*(.22+tier*.045),float=Math.sin(t*1.35+phase)*.045
    const rect=canvas!.getBoundingClientRect(),ratio=Math.min(1.7,window.devicePixelRatio||1),w=Math.max(2,Math.min(720,Math.round(rect.width*ratio))),h=Math.max(2,Math.min(480,Math.round(rect.height*ratio)))
    if(canvas!.width!==w||canvas!.height!==h){canvas!.width=w;canvas!.height=h}
    gl!.viewport(0,0,w,h);gl!.clear(gl!.COLOR_BUFFER_BIT|gl!.DEPTH_BUFFER_BIT);active=null;gl!.uniform1f(u.aspect,w/h);gl!.uniform3fv(u.accent,accent);gl!.uniform1f(u.time,t)
    const S=(m:Mesh,x:number,y:number,z:number,s:V,c:V,r:V=zero,metal=.75,glow=0)=>{const co=Math.cos(turn),si=Math.sin(turn);D(m,[x*co+z*si,y+float,-x*si+z*co],s,c,[r[0],r[1]+turn,r[2]],metal,glow)}
    const gemColor=accent
    // Each relic has a volumetric sculpt and a different moving assembly.
    switch(art.motif){
    case 'swords':
      S(hex,0,0,-.12,[.42,.51,.10],obsidian,[0,0,Math.PI/6]);S(hex,0,0,-.05,[.39,.47,.045],material,[0,0,Math.PI/6]);S(hex,0,0,.01,[.34,.40,.03],red,[0,0,Math.PI/6])
      for(const side of [-1,1]){const a=side*(.66+Math.sin(t*1.2)*.08);S(box,side*.12,.07,.17,[.095,.56,.035],steel,[0,0,a]);S(tri,side*-.22,.48,.17,[.105,.18,.037],pale,[0,0,a-Math.PI/2]);S(box,side*.34,-.25,.17,[.20,.043,.045],gold,[0,0,a]);S(box,side*.42,-.37,.17,[.055,.15,.06],obsidian,[0,0,a]);S(gem,side*.48,-.48,.19,[.065,.065,.065],gemColor,zero,.4,.3)}
      break
    case 'phoenix':
    case 'wing':
      S(gem,0,-.04,.15,[.17,.29,.12],art.motif==='phoenix'?gold:material,[0,t*.4,0]);S(ball,0,.27,.12,[.10,.12,.10],pale);S(tri,.055,.27,.21,[.11,.07,.04],gold,[0,0,-.52])
      for(const side of [-1,1])for(let i=0;i<8;i++){const a=.33+i*.15+Math.sin(t*2+phase)*.10;S(tri,side*(.15+i*.073),.09+i*.043,-.10+i*.014,[.105,.39-i*.018,.045],i%3===0?red:i%2?gold:pale,[0,side*Math.sin(t*1.4)*.26,side*-a],.85,.04*tier)}
      for(let i=0;i<5;i++)S(tri,(i-2)*.077,-.37,-.05,[.10,.28,.05],i%2?red:gold,[0,0,(i-2)*.27],.75,.1)
      break
    case 'crown':
      S(disc,0,-.21,0,[.48,.48,.095],material,[Math.PI/2,0,0]);S(torus,0,-.10,0,[.48,.48,.35],gold,[Math.PI/2,0,0]);S(torus,0,.04,0,[.44,.44,.30],pale,[Math.PI/2,0,0])
      for(let i=0;i<7+variant%3;i++){const a=i*6.283/(7+variant%3),x=Math.cos(a)*.41,z=Math.sin(a)*.33;S(tri,x,.20,z,[.14,.28+(i%2)*.07,.05],material,[0,-a+1.57,-x*.4]);S(gem,x,.43+(i%2)*.07,z,[.07,.09,.07],gemColor,[0,t*.5,0],.4,.15)}
      S(gem,0,.04,.43,[.13,.14,.08],gemColor,[0,t*.4,0],.4,.16);break
    case 'trophy':
    case 'chalice':
      S(disc,0,-.50,0,[.31,.31,.06],material,[Math.PI/2,0,0]);S(box,0,-.32,0,[.09,.20,.09],material);S(ball,0,.02,0,[.34,.37,.27],material);S(torus,0,.26,0,[.32,.32,.28],pale,[Math.PI/2,0,0]);S(disc,0,.25,0,[.28,.28,.04],obsidian,[Math.PI/2,0,0]);for(const side of [-1,1])S(torus,side*.34,.11,0,[.20,.25,.13],material,[0,0,side*.2]);S(gem,0,0,.29,[.11,.13,.06],gemColor,[0,t*.5,0],.5,.2);break
    case 'globe':
    case 'atom':
    case 'compass':
      S(ball,0,0,0,[.36,.36,.36],art.motif==='globe'?accent:obsidian,zero,.4,.1)
      for(let i=0;i<3+(tier>=3?1:0);i++){const angle=t*(.35+i*.09)+i*1.03+phase;S(torus,0,0,0,[.49,.49,.43],i%2?pale:material,[angle,i*1.1,t*.26+i*.3],.85);S(gem,Math.cos(angle)*.49,Math.sin(angle)*.49,Math.sin(angle*.7)*.23,[.055,.055,.055],gemColor,[0,t,0],.35,.4)}
      if(art.motif==='compass'){S(tri,0,.17,.42,[.12,.35,.035],pale,[0,0,t*.45-Math.PI/2]);S(tri,0,-.17,.42,[.10,.28,.035],red,[0,0,t*.45+Math.PI/2])}break
    case 'ball':
      S(ball,0,0,0,[.42,.42,.42],white,[t*.3,t*.7,0],.2)
      for(let i=0;i<12;i++){const y=1-2*(i+.5)/12,r=Math.sqrt(1-y*y),a=i*2.399+t*.7;S(hex,r*Math.cos(a)*.405,y*.405,r*Math.sin(a)*.405,[.10,.10,.045],obsidian,[Math.asin(y),1.57-a,0],.1)}
      S(torus,0,-.04,0,[.56,.56,.4],material,[1.0,t*.3,.4]);break
    case 'book':
    case 'film':
    case 'circuit':
      S(box,0,0,-.08,[.58,.44,.11],material);S(box,0,0,.03,[.51,.37,.04],obsidian);for(let i=0;i<5;i++){const y=.24-i*.12;S(box,0,y,.10,[.36-(i%3)*.07,.024,.021],art.motif==='circuit'?gemColor:white,zero,.5,.12)}
      if(art.motif==='film'){S(tri,.06,0,.20,[.21,.23,.055],pale,[0,0,0]);S(box,0,.39,.07,[.55,.09,.08],material,[0,0,Math.sin(t*1.5)*.24])}else if(art.motif==='circuit'){S(hex,0,0,.16,[.20,.20,.07],material,[0,t*.5,0]);S(gem,0,0,.24,[.13,.13,.08],gemColor,[0,t,0],.3,.3)}else S(box,0,0,.18,[.025,.34,.025],gold);break
    case 'music':
      for(const side of [-1,1]){S(ball,side*.23,-.24+(side+1)*.09,.02,[.18,.13,.12],material,[0,0,-.45]);S(box,side*.23+.12,.02+(side+1)*.09,.02,[.045,.32,.055],material)}S(box,.12,.38,.02,[.32,.065,.05],pale,[0,0,.35]);for(let i=0;i<5;i++)S(gem,-.5+i*.25,Math.sin(t*2+i)*.15-.45,-.03,[.04,.04,.04],accent,zero,.3,.45);break
    case 'tower':
    case 'peak':
      for(let i=0;i<3;i++){const x=(i-1)*.32,h=i===1?.43:.27;S(box,x,-.08,-.03,[.19,h,.20],material);S(art.motif==='peak'?tri:box,x,h-.02,.02,[.23,.12,.23],pale);S(box,x,-.12,.19,[.06,.14,.025],obsidian)}S(gem,0,.42,.05,[.10,.12,.09],accent,[0,t*.5,0],.4,.2);break
    case 'eye':
      S(ball,0,0,0,[.57,.29,.17],material);S(ball,0,0,.13,[.46,.21,.10],white);S(ball,Math.sin(t*.8)*.075,0,.23,[.16,.16,.065],accent);S(ball,Math.sin(t*.8)*.075,0,.29,[.08,.08,.035],obsidian);S(torus,0,0,0,[.57,.34,.2],pale,[0,t*.28,0]);break
    case 'bolt':
    case 'flame':
      for(let i=0;i<4;i++){const y=.29-i*.17;S(tri,(i%2?-.09:.09),y,0,[.19,.25,.09],i%2?material:accent,[0,0,i%2?2.65:-.35],.6,.15)}for(let i=0;i<5;i++)S(gem,Math.sin(i*1.3+t)*.36,-.4+i*.19,-.1,[.045,.08,.045],accent,[0,t,0],.2,.5);break
    case 'shield':
      S(hex,0,0,0,[.48,.55,.13],material,[0,0,Math.PI/6]);S(hex,0,0,.13,[.39,.46,.05],obsidian,[0,0,Math.PI/6]);S(box,0,0,.21,[.075,.33,.045],pale);S(box,0,.08,.21,[.25,.065,.045],pale);break
    default:
      S(gem,0,0,.03,[.39,.53,.32],accent,[t*.22,t*.45,0],.55,.13)
      for(let i=0;i<5+variant%3;i++){const a=i*6.283/(5+variant%3)+t*.13;S(tri,Math.cos(a)*.44,Math.sin(a)*.44,-.13,[.15,.22,.07],material,[0,0,a-Math.PI/2])}
    }
    // Individual orbiting fragments, unique seed, rarity controls geometry and density.
    for(let i=0;i<4+tier*3;i++){const a=i*2.399+phase+t*(.24+(i%3)*.08),radius=.67+(i%4)*.075;const y=Math.sin(a*1.25)*.46;D(gem,[Math.cos(a)*radius,y,Math.sin(a)*.35-.13],[.017+(i%3)*.009,.025+(i%2)*.012,.022],i%3?pale:accent,[a,a*.7,a*.4],.65,.3)}
    if(tier>=3){const spin=t*.23+phase;D(torus,[0,-.06,-.48],[.79,.79,.25],material,[.8,spin,.5],.9,.05);if(tier===4)D(torus,[0,-.06,-.60],[.88,.88,.25],accent,[1.1,-spin,.9],.5,.12)}
    if(!dead&&!motion.current)frame=requestAnimationFrame(render)
    else if(!dead)frame=requestAnimationFrame(render)
   }
   const wake=()=>{if(!dead&&!frame&&!document.hidden)frame=requestAnimationFrame(render)};document.addEventListener('visibilitychange',wake);setReady(true);wake()
   return()=>{dead=true;stop();document.removeEventListener('visibilitychange',wake);canvas.removeEventListener('webglcontextlost',lost);meshes.forEach(m=>{gl.deleteBuffer(m.v);gl.deleteBuffer(m.i)});gl.deleteShader(vs);gl.deleteShader(fs);gl.deleteProgram(program)}
  }catch{stop();setReady(false);canvas.removeEventListener('webglcontextlost',lost);meshes.forEach(m=>{gl.deleteBuffer(m.v);gl.deleteBuffer(m.i)});gl.deleteShader(vs);gl.deleteShader(fs);gl.deleteProgram(program)}
 },[art.seed,art.motif,art.tier,art.variant])
 return <canvas ref={ref} data-ready={ready?'yes':'no'} aria-hidden="true" style={{position:'absolute',inset:0,width:'100%',height:'100%',opacity:ready?1:0}}/>
}
