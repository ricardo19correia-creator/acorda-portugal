'use client'
import {useEffect,useRef,useState} from 'react'
import type {PresenterMoment} from '@/lib/presenter'

// Self-contained WebGL bust: closed 3D meshes, depth buffer, directional and
// rim lights, independently articulated head, jaw and arms. The face uses an
// original concept-derived diffuse texture, not an external celebrity photo.
type V=[number,number,number]
type Mesh={buffer:WebGLBuffer|null;index:WebGLBuffer|null;count:number}
type Props={mouth:number;speaking:boolean;reduced:boolean;moment:PresenterMoment}
const FACE='/assets/presenter/afonso-face.jpg'
const VS=`
precision highp float;
attribute vec3 a_position,a_normal;
uniform vec3 u_scale,u_pos,u_rotation,u_pivot,u_parent;
uniform float u_aspect,u_bob,u_jaw,u_face;
varying vec3 v_normal,v_local,v_world;
vec3 rotate(vec3 p,vec3 r){
 float c=cos(r.x),s=sin(r.x);p=vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);
 c=cos(r.y);s=sin(r.y);p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);
 c=cos(r.z);s=sin(r.z);return vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);
}
void main(){
 vec3 p=a_position;
 if(u_face>.5) p.y-=u_jaw*.055*smoothstep(.12,.75,-p.y)*smoothstep(.15,.9,p.z);
 p=rotate(p*u_scale,u_rotation)+u_pos;
 p=rotate(p-u_pivot,u_parent)+u_pivot;
 p.y+=u_bob;
 v_normal=normalize(rotate(rotate(a_normal/u_scale,u_rotation),u_parent));
 v_local=a_position;v_world=p;
 gl_Position=vec4(p.x/u_aspect,p.y,-p.z*.35,1.);
}`
const FS=`
precision mediump float;
uniform vec3 u_color,u_rim;
uniform float u_metal,u_face,u_textureReady,u_jaw,u_blink,u_emotion,u_time;
uniform sampler2D u_texture;
varying vec3 v_normal,v_local,v_world;
void main(){
 vec3 n=normalize(v_normal);
 vec3 light=normalize(vec3(-.6,.8,1.2));
 float diffuse=max(dot(n,light),0.);
 float spec=pow(max(dot(n,normalize(light+vec3(0.,0.,1.))),0.),mix(24.,72.,u_metal));
 float rim=pow(1.-max(n.z,0.),2.5);
 vec3 base=u_color;
 if(u_face>.5 && u_textureReady>.5){
   vec2 uv=vec2(.5+v_local.x*.50,.5-v_local.y*.50);
   vec2 lipDist=(uv-vec2(.52,.70))/vec2(.25,.13);
   float lip=exp(-dot(lipDist,lipDist));
   uv.y+=(uv.y-.70)*lip*(.38-u_jaw*.75);
   float eyeDist=(uv.y-.32)/.055;
   float eye=exp(-eyeDist*eyeDist)*smoothstep(.05,.25,uv.x)*(1.-smoothstep(.76,.97,uv.x));
   uv.y+=(.32-uv.y)*eye*u_blink*.8;
   float mask=smoothstep(.32,.68,v_local.z)*smoothstep(.02,.13,uv.x)*(1.-smoothstep(.87,.98,uv.x))*smoothstep(.02,.10,uv.y)*(1.-smoothstep(.90,1.,uv.y));
   base=mix(base,texture2D(u_texture,clamp(uv,.001,.999)).rgb,mask);
   base=mix(base,base*vec3(1.05,.99,.96),u_emotion*.12);
 }
 float cloth=sin(v_world.x*145.+sin(v_world.y*150.))*.012;
 vec3 c=base*(.56+.48*diffuse)+spec*(.08+u_metal*.75)*vec3(1.,.86,.58)+rim*u_rim*(.10+u_metal*.15);
 c+=cloth*(1.-u_metal);
 gl_FragColor=vec4(clamp(c,0.,1.),1.);
}`
function shader(g:WebGLRenderingContext,type:number,src:string){const s=g.createShader(type);if(!s)throw Error('shader');g.shaderSource(s,src);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS)){const log=g.getShaderInfoLog(s);g.deleteShader(s);throw Error(log||'shader')};return s}
function parametric(g:WebGLRenderingContext,rows:number,cols:number,fn:(v:number,u:number)=>[V,V]):Mesh{
 const data:number[]=[],idx:number[]=[]
 for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){const [p,n]=fn(i/rows,j/cols);data.push(...p,...n)}
 for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const a=i*(cols+1)+j,b=a+cols+1;idx.push(a,b,a+1,b,b+1,a+1)}
 const buffer=g.createBuffer(),index=g.createBuffer()
 g.bindBuffer(g.ARRAY_BUFFER,buffer);g.bufferData(g.ARRAY_BUFFER,new Float32Array(data),g.STATIC_DRAW)
 g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,index);g.bufferData(g.ELEMENT_ARRAY_BUFFER,new Uint16Array(idx),g.STATIC_DRAW)
 return {buffer,index,count:idx.length}
}
function sphere(g:WebGLRenderingContext){return parametric(g,24,32,(v,u)=>{const a=v*Math.PI,b=u*Math.PI*2;const p:V=[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];return [p,p]})}
function headMesh(g:WebGLRenderingContext){return parametric(g,32,40,(v,u)=>{const a=v*Math.PI,b=u*Math.PI*2;const n:V=[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];const x=n[0],y=n[1],z=n[2],f=Math.max(0,z);const jaw=1-.18*Math.max(0,-y);const nose=Math.exp(-((x/.20)**2)-(((y+.05)/.20)**2))*.15*f;const chin=Math.exp(-((x/.4)**2)-(((y+.68)/.24)**2))*.07*f;return [[x*jaw,y,z+nose+chin],n]})}
function torus(g:WebGLRenderingContext){return parametric(g,10,40,(v,u)=>{const a=u*2*Math.PI,b=v*2*Math.PI,rad=1+.09*Math.cos(b);return [[rad*Math.cos(a),rad*Math.sin(a),.09*Math.sin(b)],[Math.cos(b)*Math.cos(a),Math.cos(b)*Math.sin(a),Math.sin(b)]]})}
function cone(g:WebGLRenderingContext){return parametric(g,12,24,(v,u)=>{const a=u*2*Math.PI,rad=1-v;return [[rad*Math.cos(a),v*2-1,rad*Math.sin(a)],[Math.cos(a)*.89,.45,Math.sin(a)*.89]]})}
const GOLD:V=[.80,.49,.14],GREEN:V=[.035,.25,.16],RED:V=[.42,.035,.07],SKIN:V=[.61,.37,.24],HAIR:V=[.11,.075,.055],SILVER:V=[.38,.33,.29],CREAM:V=[.82,.77,.62],DARK:V=[.08,.07,.07],EMERALD:V=[.025,.69,.36]
const ZERO:V=[0,0,0],HEAD:V=[0,.42,.04]
export function AfonsoRoyal3D(props:Props){
 const node=useRef<HTMLCanvasElement>(null),motion=useRef(props)
 motion.current=props
 const [ready,setReady]=useState(false)
 useEffect(()=>{
  const canvas=node.current;if(!canvas)return
  const g=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,powerPreference:'low-power'})
  if(!g)return
  let frame=0,dead=false,visible=true,last=0,observer:IntersectionObserver|null=null,tex:WebGLTexture|null=null,textureReady=false,vs:WebGLShader|null=null,fs:WebGLShader|null=null,program:WebGLProgram|null=null
  const meshes:Mesh[]=[]
  const start=performance.now()
  function stop(){cancelAnimationFrame(frame);frame=0}
  const lost=(e:Event)=>{e.preventDefault();stop();setReady(false)}
  canvas.addEventListener('webglcontextlost',lost)
  try{
   vs=shader(g,g.VERTEX_SHADER,VS);fs=shader(g,g.FRAGMENT_SHADER,FS);program=g.createProgram();if(!program)throw Error('program')
   g.attachShader(program,vs);g.attachShader(program,fs);g.linkProgram(program)
   if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program)||'link')
   g.useProgram(program)
   const ball=sphere(g),head=headMesh(g),ring=torus(g),spike=cone(g);meshes.push(ball,head,ring,spike)
   const locations=Object.fromEntries(['scale','pos','rotation','pivot','parent','aspect','bob','jaw','face','color','rim','metal','textureReady','blink','emotion','time','texture'].map(k=>[k,g.getUniformLocation(program!,'u_'+k)]))
   const pos=g.getAttribLocation(program,'a_position'),normal=g.getAttribLocation(program,'a_normal')
   const U=(n:string,v:number)=>g.uniform1f(locations[n],v)
   const V3=(n:string,v:V)=>g.uniform3f(locations[n],...v)
   tex=g.createTexture();g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,tex)
   g.texImage2D(g.TEXTURE_2D,0,g.RGBA,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array([155,94,61,255]))
   g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);g.uniform1i(locations.texture,0)
   const img=new Image();img.onload=()=>{if(dead||g.isContextLost())return;g.bindTexture(g.TEXTURE_2D,tex);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,img);textureReady=true};img.src=FACE
   g.clearColor(0,0,0,0);g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);g.disable(g.CULL_FACE)
   let activeMesh:Mesh|null=null
   const draw=(m:Mesh,p:V,s:V,c:V,metal=0,r:V=ZERO,parent:V=ZERO,pivot:V=ZERO,face=0)=>{
    if(activeMesh!==m){activeMesh=m;g.bindBuffer(g.ARRAY_BUFFER,m.buffer);g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,m.index);if(pos>=0){g.enableVertexAttribArray(pos);g.vertexAttribPointer(pos,3,g.FLOAT,false,24,0)}if(normal>=0){g.enableVertexAttribArray(normal);g.vertexAttribPointer(normal,3,g.FLOAT,false,24,12)}}
    V3('pos',p);V3('scale',s);V3('color',c);V3('rotation',r);V3('parent',parent);V3('pivot',pivot);U('metal',metal);U('face',face);g.drawElements(g.TRIANGLES,m.count,g.UNSIGNED_SHORT,0)
   }
   let jaw=0,emotion=0
   function render(now:number){
    frame=0;if(dead||!visible||document.hidden||g!.isContextLost())return
    if(now-last<33){frame=requestAnimationFrame(render);return};last=now
    const m=motion.current,t=m.reduced?0:(now-start)/1000,animated=!m.reduced
    const positive=m.moment==='correct'||m.moment==='win',negative=m.moment==='wrong'||m.moment==='loss'||m.moment==='timeout'
    const target=positive?1:negative?-.65:0;emotion=animated?emotion*.85+target*.15:0
    jaw=animated&&m.speaking?jaw*.35+Math.max(0,Math.min(1,m.mouth))*.65:0
    const blink=animated?Math.max(0,1-Math.abs((t%4.2)-3.9)/.09):0
    const headRot:V=[animated?Math.sin(t*1.7)*.035+emotion*.055:0,animated?Math.sin(t*.85)*.12+(m.speaking?Math.sin(t*1.8)*.04:0):0,animated?Math.sin(t*.7)*.026:0]
    const rect=canvas!.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1),w=Math.max(2,Math.min(640,Math.round(rect.width*dpr))),h=Math.max(2,Math.min(640,Math.round(rect.height*dpr)))
    if(canvas!.width!==w||canvas!.height!==h){canvas!.width=w;canvas!.height=h}
    g!.viewport(0,0,w,h);g!.clear(g!.COLOR_BUFFER_BIT|g!.DEPTH_BUFFER_BIT);activeMesh=null
    U('aspect',w/h);U('bob',animated?Math.sin(t*1.55)*.007:0);U('jaw',jaw);U('blink',blink);U('emotion',emotion);U('time',t);U('textureReady',textureReady?1:0)
    V3('rim',positive?[.2,1,.6]:negative?[1,.22,.21]:[.95,.69,.24])
    // Three genuine toroidal armillary rings behind the character, depth-tested.
    const spin=animated?t*.28:0
    for(let i=0;i<3;i++)draw(ring,[0,.12,-.56],[.79,.79,.43],GOLD,.75,[i*.95+.35,spin+i*.63,i*.4])
    // Layered tailored robe and shoulder cape, dark velvet and gold edging.
    draw(ball,[0,-.52,-.10],[.64,.66,.28],RED)
    draw(ball,[0,-.58,.04],[.52,.62,.31],GREEN)
    draw(ball,[0,-.47,.245],[.22,.57,.11],RED)
    draw(ball,[0,-.05,.18],[.16,.22,.17],CREAM)
    for(const side of [-1,1]){
     draw(ball,[side*.49,-.25,.04],[.25,.17,.28],GOLD,.78,[0,0,side*.35])
     draw(ball,[side*.49,-.235,.10],[.21,.13,.245],GREEN,0,[0,0,side*.35])
     draw(ball,[side*.23,-.33,.29],[.045,.34,.045],GOLD,.7,[0,0,side*.48])
     draw(ball,[side*.33,-.77,.25],[.025,.32,.027],GOLD,.7,[0,0,side*.10])
     // Independently rotating shoulder, forearm, articulated gesture and hand.
     const gest=animated?(m.speaking?.18+Math.sin(t*2.7)*.13:Math.sin(t*.9)*.055)+(positive?.18:0):0
     const pivot:V=[side*.50,-.30,.04],rot:V=[-gest*.5,0,side*gest]
     draw(ball,[side*.56,-.52,.07],[.15,.29,.15],GREEN,0,[0,0,side*.20],rot,pivot)
     draw(ball,[side*.52,-.76,.25],[.15,.22,.16],RED,0,[-.65,0,-side*.28],rot,pivot)
     draw(ball,[side*.44,-.65,.43],[.128,.061,.109],GOLD,.72,[.2,0,-side*.24],rot,pivot)
     draw(ball,[side*.40,-.58,.49],[.09,.12,.07],SKIN,0,[0,0,-side*.45],rot,pivot)
    }
    for(let i=0;i<4;i++)draw(ball,[0,-.29-i*.17,.36],[.035,.035,.019],GOLD,.85)
    draw(ring,[-.26,-.28,.35],[.12,.12,.12],GOLD,.85,[.2,.1,0])
    draw(ball,[-.26,-.28,.36],[.08,.08,.04],EMERALD,.45)
    draw(ring,[-.26,-.28,.40],[.08,.08,.08],GOLD,.9,[0,.85,0])
    draw(ring,[-.26,-.28,.40],[.08,.08,.08],GOLD,.9,[.85,0,0])
    draw(ball,[0,.04,.03],[.15,.25,.15],SKIN)
    // Face, ears, swept hair and crown move as one articulated head group.
    const hd=(mesh:Mesh,p:V,s:V,c:V,metal=0,r:V=ZERO,face=0)=>draw(mesh,p,s,c,metal,r,headRot,HEAD,face)
    hd(ball,[0,.47,-.035],[.335,.40,.29],HAIR)
    hd(head,HEAD,[.277,.357,.266],SKIN,0,ZERO,1)
    for(const side of [-1,1]){
     hd(ball,[side*.274,.40,.03],[.052,.085,.050],SKIN)
     hd(ball,[side*.277,.53,-.01],[.065,.23,.20],HAIR,0,[0,0,-side*.2])
     for(let i=0;i<5;i++)hd(ball,[side*(.245+i*.012),.30+i*.085,.01],[.04,.10,.10],i%3===0?SILVER:HAIR,0,[0,0,side*.38])
    }
    // A sculpted lower jaw under the diffuse face deforms with the audio.
    hd(ball,[0,.155-jaw*.022,.06],[.16,.085,.15],HAIR)
    for(let i=0;i<7;i++){const x=-.22+i*.073;hd(ball,[x,.724-.035*Math.abs(x)/.22,.04],[.071,.11,.21],i%3===0?SILVER:HAIR,0,[0,0,-.25])}
    // Gilded crown with volumetric ring, spires, pearls and emeralds.
    hd(ring,[0,.755,-.008],[.31,.27,.12],GOLD,.95,[Math.PI/2,0,0])
    hd(ring,[0,.805,-.008],[.295,.255,.11],GOLD,.95,[Math.PI/2,0,0])
    for(let i=0;i<10;i++){const a=i*Math.PI*2/10,x=.285*Math.cos(a),z=.235*Math.sin(a);hd(spike,[x,.83+(i%2)*.025,z],[.045,.09+(i%2)*.02,.04],GOLD,.85,[0,0,-x*.5]);hd(ball,[x,.905+(i%2)*.045,z],[.029,.029,.029],GOLD,.9);hd(ball,[x,.786,z],[.033,.036,.025],i%2?EMERALD:RED,.48)}
    hd(ball,[0,.838,.244],[.058,.075,.035],GOLD,.9)
    hd(ball,[0,.838,.269],[.037,.053,.025],EMERALD,.55)
    if(!dead)frame=requestAnimationFrame(render)
   }
   const wake=()=>{if(!dead&&!frame&&visible&&!document.hidden)frame=requestAnimationFrame(render)}
   observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;if(visible)wake();else stop()})
   observer?.observe(canvas)
   document.addEventListener('visibilitychange',wake)
   setReady(true);wake()
   return()=>{dead=true;stop();observer?.disconnect();document.removeEventListener('visibilitychange',wake);canvas.removeEventListener('webglcontextlost',lost);meshes.forEach(m=>{g.deleteBuffer(m.buffer);g.deleteBuffer(m.index)});g.deleteTexture(tex);g.deleteProgram(program);g.deleteShader(vs);g.deleteShader(fs)}
  }catch{setReady(false);stop();canvas.removeEventListener('webglcontextlost',lost);meshes.forEach(m=>{g.deleteBuffer(m.buffer);g.deleteBuffer(m.index)});g.deleteTexture(tex);g.deleteProgram(program);g.deleteShader(vs);g.deleteShader(fs)}
 },[])
 return <><img src={FACE} alt="" draggable={false} style={{position:'absolute',inset:'12% 20% 5%',width:'60%',height:'83%',objectFit:'contain',borderRadius:'40%',opacity:ready?0:1}}/><canvas ref={node} aria-hidden="true" data-renderer={ready?'webgl-3d':'fallback'} style={{position:'absolute',inset:0,width:'100%',height:'100%',opacity:ready?1:0,zIndex:2}}/></>
}
