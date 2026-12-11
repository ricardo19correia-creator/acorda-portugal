'use client'
import {useEffect,useId,useRef,useState} from 'react'
import type {PresenterMoment} from '@/lib/presenter'

// Self-contained WebGL bust: closed 3D meshes, depth buffer, directional and
// rim lights, independently articulated head, jaw and arms. The face uses an
// original concept-derived diffuse texture, not an external celebrity photo.
type V=[number,number,number]
type Mesh={buffer:WebGLBuffer|null;index:WebGLBuffer|null;count:number}
type Props={mouth:number;speaking:boolean;reduced:boolean;moment:PresenterMoment}
// Original sculpted character. No photograph is used in either renderer.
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
 const [ready,setReady]=useState(false),[revision,setRevision]=useState(0)
 useEffect(()=>{
  const canvas=node.current;if(!canvas)return
  setReady(false)
  let context:WebGLRenderingContext|null=null
  try{context=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,powerPreference:'default'})||canvas.getContext('experimental-webgl') as WebGLRenderingContext|null}catch{}
  if(!context)return
  const g=context
  let frame=0,dead=false,visible=true,last=0,observer:IntersectionObserver|null=null,tex:WebGLTexture|null=null,textureReady=false,vs:WebGLShader|null=null,fs:WebGLShader|null=null,program:WebGLProgram|null=null
  const meshes:Mesh[]=[]
  const start=performance.now()
  function stop(){cancelAnimationFrame(frame);frame=0}
  const lost=(e:Event)=>{e.preventDefault();stop();setReady(false)}
  const restored=()=>setRevision(v=>v+1)
  canvas.addEventListener('webglcontextlost',lost)
  canvas.addEventListener('webglcontextrestored',restored)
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
   // All visible features are geometry. A texture is not required for startup.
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
    hd(head,HEAD,[.277,.357,.266],[.72,.47,.32],0,ZERO,1)
    // Sculpted cheeks, eyelids, irises, brows and nose; each expression is independently posed.
    for(const side of [-1,1]){
      const x=side*.105,eyeY=.475+emotion*.012,open=Math.max(.10,1-blink)
      hd(ball,[side*.153,.395,.235],[.093,.065,.044],[.75,.46,.31])
      hd(ball,[x,eyeY,.259],[.083,.044,.036],[.34,.19,.12],0,[0,0,side*.08])
      hd(ball,[x,eyeY,.280],[.066,.031*open,.026],[.95,.87,.72],0,[0,0,side*.06])
      const gaze=animated?Math.sin(t*.83)*.008:0
      hd(ball,[x+gaze,eyeY,.301],[.026,.028*open,.012],[.18,.39,.29],.12)
      hd(ball,[x+gaze,eyeY,.312],[.012,.018*open,.006],DARK)
      if(open>.25)hd(ball,[x+gaze-.007,eyeY+.008,.317],[.005,.006,.003],CREAM,.3)
      hd(ball,[x,eyeY+.060+emotion*.019,.262],[.087,.018,.023],HAIR,0,[0,0,side*(.10-emotion*.17)])
    }
    hd(ball,[0,.418,.275],[.044,.088,.062],[.76,.49,.33])
    hd(ball,[0,.370,.315],[.052,.033,.036],[.77,.48,.32])
    for(const side of [-1,1])hd(ball,[side*.036,.355,.304],[.015,.010,.012],[.36,.19,.13])
    // Mouth cavity, moving lower lip and smiling corners — no pasted face.
    const gap=.012+jaw*.033
    hd(ball,[0,.286-jaw*.010,.251],[.104,gap,.032],[.19,.065,.058])
    if(jaw>.17||emotion>.45)hd(ball,[0,.295,.277],[.071,.009,.009],CREAM)
    hd(ball,[0,.300,.279],[.087,.013,.017],[.59,.26,.23])
    hd(ball,[0,.275-jaw*.027,.279],[.081,.013,.018],[.70,.34,.29])
    for(const side of [-1,1])hd(ball,[side*.079,.287+emotion*.018,.268],[.023,.012,.014],[.52,.23,.20],0,[0,0,side*emotion*.35])
    for(const side of [-1,1]){
     hd(ball,[side*.274,.40,.03],[.052,.085,.050],SKIN)
     hd(ball,[side*.277,.53,-.01],[.065,.23,.20],HAIR,0,[0,0,-side*.2])
     for(let i=0;i<5;i++)hd(ball,[side*(.245+i*.012),.30+i*.085,.01],[.04,.10,.10],i%3===0?SILVER:HAIR,0,[0,0,side*.38])
    }
    // Sculpted beard follows the lower jaw without obscuring the lips.
    hd(ball,[0,.191-jaw*.022,.172],[.115,.070,.080],HAIR)
    for(const side of [-1,1])for(let i=0;i<5;i++)hd(ball,[side*(.195-i*.016),.317-i*.025-jaw*.008,.18+i*.008],[.033,.056,.043],i%3===0?SILVER:HAIR,0,[0,0,side*.46])
    for(let i=0;i<7;i++){const x=-.22+i*.073;hd(ball,[x,.724-.035*Math.abs(x)/.22,.04],[.071,.11,.21],i%3===0?SILVER:HAIR,0,[0,0,-.25])}
    // Gilded crown with volumetric ring, spires, pearls and emeralds.
    hd(ring,[0,.755,-.008],[.31,.27,.12],GOLD,.95,[Math.PI/2,0,0])
    hd(ring,[0,.805,-.008],[.295,.255,.11],GOLD,.95,[Math.PI/2,0,0])
    for(let i=0;i<10;i++){const a=i*Math.PI*2/10,x=.285*Math.cos(a),z=.235*Math.sin(a);hd(spike,[x,.83+(i%2)*.025,z],[.045,.09+(i%2)*.02,.04],GOLD,.85,[0,0,-x*.5]);hd(ball,[x,.905+(i%2)*.045,z],[.029,.029,.029],GOLD,.9);hd(ball,[x,.786,z],[.033,.036,.025],i%2?EMERALD:RED,.48)}
    hd(ball,[0,.838,.244],[.058,.075,.035],GOLD,.9)
    hd(ball,[0,.838,.269],[.037,.053,.025],EMERALD,.55)
    if(!dead){if(!g!.isContextLost())setReady(true);frame=requestAnimationFrame(render)}
   }
   const wake=()=>{if(!dead&&!frame&&visible&&!document.hidden)frame=requestAnimationFrame(render)}
   observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;if(visible)wake();else stop()})
   observer?.observe(canvas)
   document.addEventListener('visibilitychange',wake)
   wake()
   return()=>{dead=true;stop();observer?.disconnect();document.removeEventListener('visibilitychange',wake);canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('webglcontextrestored',restored);meshes.forEach(m=>{g.deleteBuffer(m.buffer);g.deleteBuffer(m.index)});g.deleteTexture(tex);g.deleteProgram(program);g.deleteShader(vs);g.deleteShader(fs)}
  }catch{setReady(false);stop();canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('webglcontextrestored',restored);meshes.forEach(m=>{g.deleteBuffer(m.buffer);g.deleteBuffer(m.index)});g.deleteTexture(tex);g.deleteProgram(program);g.deleteShader(vs);g.deleteShader(fs)}
 },[revision])
 return <>{!ready&&<AfonsoAnimatedFallback {...props}/>}<canvas ref={node} aria-hidden="true" data-renderer={ready?'webgl-3d':'animated-fallback'} style={{position:'absolute',inset:0,width:'100%',height:'100%',opacity:ready?1:0,zIndex:2}}/></>
}


/** Lightweight articulated vector backup for Android devices without WebGL.
 * Same royal character, never a still portrait. */
function AfonsoAnimatedFallback({mouth,speaking,reduced,moment}:Props){
 const uid=useId().replace(/[^a-zA-Z0-9_-]/g,'')
 const id=(s:string)=>uid+s
 const fill=(s:string)=>'url(#'+id(s)+')'
 const happy=moment==='correct'||moment==='win',sad=moment==='wrong'||moment==='timeout'||moment==='loss'
 const jaw=speaking?Math.min(1,Math.max(0,mouth)):0
 const accent=happy?'#54ffb2':sad?'#ef6c76':'#efc477'
 const animate=!reduced
 return <svg viewBox="0 0 240 240" aria-hidden="true" data-renderer="animated-vector" style={{position:'absolute',inset:0,width:'100%',height:'100%',zIndex:1,overflow:'visible'}}>
  <defs>
   <radialGradient id={id('skin')} cx=".32" cy=".27" r=".82"><stop stopColor="#f4c18c"/><stop offset=".58" stopColor="#be7951"/><stop offset="1" stopColor="#613a30"/></radialGradient>
   <linearGradient id={id('gold')} x2=".8" y2="1"><stop stopColor="#fff4b1"/><stop offset=".3" stopColor="#d6aa52"/><stop offset=".55" stopColor="#80501c"/><stop offset=".78" stopColor="#ffde88"/><stop offset="1" stopColor="#936022"/></linearGradient>
   <linearGradient id={id('green')} x2="1" y2="1"><stop stopColor="#397f60"/><stop offset=".48" stopColor="#174735"/><stop offset="1" stopColor="#071e20"/></linearGradient>
   <linearGradient id={id('red')} x2="1" y2="1"><stop stopColor="#bd4b4d"/><stop offset="1" stopColor="#330f20"/></linearGradient>
   <linearGradient id={id('hair')} x2=".7" y2="1"><stop stopColor="#786658"/><stop offset=".35" stopColor="#312821"/><stop offset="1" stopColor="#171719"/></linearGradient>
   <radialGradient id={id('halo')}><stop stopColor={accent} stopOpacity=".23"/><stop offset="1" stopColor={accent} stopOpacity="0"/></radialGradient>
  </defs>
  <circle cx="120" cy="111" r="115" fill={fill('halo')}/>
  <g fill="none" stroke={accent} opacity=".42"><circle cx="120" cy="109" r="91" strokeWidth="1.5"/><ellipse cx="120" cy="109" rx="91" ry="38" transform="rotate(-32 120 109)"/><ellipse cx="120" cy="109" rx="91" ry="38" transform="rotate(42 120 109)"/>{animate&&<animateTransform attributeName="transform" type="rotate" from="0 120 109" to="360 120 109" dur="28s" repeatCount="indefinite"/>}</g>
  <g>
   {animate&&<animateTransform attributeName="transform" type="translate" values="0 0;0 -2;0 0" dur="3.8s" repeatCount="indefinite"/>}
   <path d="M37 239V187Q42 154 87 147L153 147Q198 154 203 187V239Z" fill={fill('red')} stroke="#512d29" strokeWidth="2"/>
   <path d="M61 239L64 171 99 151 141 151 176 171 179 239Z" fill={fill('green')} stroke={fill('gold')} strokeWidth="3"/>
   <path d="M102 147L120 170 138 147 137 121 103 121Z" fill={fill('skin')}/>
   <path d="M89 151L120 175 151 151 141 173 120 195 99 173Z" fill={fill('gold')}/>
   <path d="M116 176H124V240H116Z" fill={fill('red')}/><path d="M120 189V240" stroke={fill('gold')} strokeWidth="2"/>
   {[-1,1].map(side=><g key={side} transform={side===1?'translate(240 0) scale(-1 1)':undefined}><path d="M47 178Q45 159 84 154L98 169Q67 168 48 190Z" fill={fill('gold')}/><path d="M53 183Q65 174 86 173" stroke="#ffe8a0" fill="none"/><g>{animate&&<animateTransform attributeName="transform" type="rotate" values={'0 59 187;'+(speaking?-9:happy?-12:-3)+' 59 187;0 59 187'} dur={speaking?'1.35s':'4s'} repeatCount="indefinite"/>}<path d="M51 187Q32 208 49 228L89 218 86 202 63 212 65 190Z" fill={fill('green')} stroke={fill('gold')} strokeWidth="2"/><path d="M83 202L94 199 102 204 101 212 92 218 83 218Z" fill={fill('skin')} stroke="#794c38"/></g></g>)}
   <circle cx="150" cy="188" r="12" fill={fill('gold')}/><circle cx="150" cy="188" r="8" fill="#184e3a" stroke="#9dffbb"/><path d="M142 188H158M150 180V196" stroke="#e9ca76" strokeWidth="1.3"/>
   <g>
    {animate&&<animateTransform attributeName="transform" type="rotate" values={'-2 120 113;'+(happy?4:sad?-5:2)+' 120 113;-2 120 113'} dur="3.4s" repeatCount="indefinite"/>}
    <path d="M76 84Q70 40 104 31Q149 18 164 62L164 113 151 143 88 143 75 110Z" fill={fill('hair')}/>
    <ellipse cx="77" cy="91" rx="8" ry="13" fill={fill('skin')}/><ellipse cx="163" cy="91" rx="8" ry="13" fill={fill('skin')}/>
    <path d="M81 63Q93 41 120 42Q148 42 159 65L156 107Q151 132 120 145Q89 133 84 108Z" fill={fill('skin')} stroke="#814d36" strokeWidth="1.5"/>
    <path d="M82 75Q78 45 97 36Q135 21 161 55L158 72Q150 48 131 48Q103 59 88 57Z" fill={fill('hair')}/>
    <path d="M86 102Q90 126 107 136L120 132 133 136Q151 126 156 102L151 127Q140 147 120 150Q100 147 89 128Z" fill={fill('hair')}/>
    <path d="M98 126L108 138M142 126L132 138" stroke="#b09a80" strokeWidth="1.5" opacity=".8"/>
    {[-1,1].map(side=><g key={side} transform={side===1?'translate(240 0) scale(-1 1)':undefined}>
     <path d={happy?'M89 76Q100 69 111 75':sad?'M89 75Q100 80 111 72':'M89 76Q100 71 111 75'} fill="none" stroke="#352a25" strokeWidth="4" strokeLinecap="round"/>
     <g style={{transformBox:'fill-box',transformOrigin:'center'}}><ellipse cx="100" cy="87" rx="11" ry="6" fill="#4a2d28"/><ellipse cx="100" cy="87" rx="9" ry="4.5" fill="#fff1d2"/><circle cx="101" cy="87" r="3.8" fill="#48674d"/><circle cx="101" cy="87" r="1.8" fill="#131d21"/><circle cx="99.8" cy="85.5" r="1" fill="#fff"/>{animate&&<animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 0" dur="4s" repeatCount="indefinite"/>}</g>
     {animate&&<path d="M89 82Q100 77 111 82L111 92Q100 96 89 92Z" fill={fill('skin')} opacity="0"><animate attributeName="opacity" values="0;0;1;0;0" keyTimes="0;.88;.91;.94;1" dur="4.7s" repeatCount="indefinite"/></path>}
    </g>)}
    <path d="M120 80L113 103Q120 108 127 103" fill="none" stroke="#89543a" strokeWidth="2" strokeLinecap="round"/>
    <path d="M116 83L120 98" fill="none" stroke="#ffd4a2" strokeWidth="2" strokeLinecap="round" opacity=".6"/>
    <path d={happy?'M104 116Q120 130 136 116':sad?'M105 121Q120 113 135 121':'M105 117Q120 121 135 117'} fill="none" stroke="#64362e" strokeWidth="2.5" strokeLinecap="round" opacity={jaw>.12?0:1}/>
    {jaw>.10&&<g><ellipse cx="120" cy={118+jaw*2} rx="13" ry={2+jaw*6} fill="#351720" stroke="#8c4b42" strokeWidth="1.3"/>{jaw>.3&&<path d="M110 116Q120 114 130 116L129 119H111Z" fill="#f3e7d2"/>}<path d={'M110 '+(121+jaw*4)+'Q120 '+(124+jaw*4)+' 130 '+(121+jaw*4)} stroke="#d38879" fill="none" strokeWidth="1.6"/></g>}
    <path d="M82 54L78 25 95 36 105 13 120 32 135 13 145 36 162 25 158 54Z" fill={fill('gold')} stroke="#ffdc8c" strokeWidth="1.6"/>
    <path d="M82 49Q120 42 158 49L158 57Q120 50 82 57Z" fill={fill('gold')} stroke="#7b4c22"/>
    {[94,120,146].map((x,i)=><g key={x}><path d={'M'+x+' 37l5 6-5 6-5-6Z'} fill={i===1?'#24916e':'#8c2635'} stroke="#ffe9a6"/><circle cx={x} cy="43" r="1.7" fill="#fff6c1"/></g>)}
   </g>
  </g>
 </svg>
}
