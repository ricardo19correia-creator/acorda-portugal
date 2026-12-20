import type { MeritArenaDesign } from './merit-arenas'

/** Real-time GPU cinematography. The plates and their camera-space Z buffers
 * come from physically shaded Blender sets, not generic icon artwork.
 * Reproject the surfaces using their measured depth, animate moving sources
 * and project an independent 3D environmental particle field. */
export type CinematicPreset={kind:number;density:number;tint:string;secondary:string;beam:number;motion:number}
export const CINEMATIC_PRESETS:Record<string,CinematicPreset>={
 portugal:{kind:0,density:45,tint:'#f8d48c',secondary:'#70e9af',beam:.80,motion:.85},
 'futebol-portugues':{kind:1,density:108,tint:'#e9fff5',secondary:'#77baff',beam:1.15,motion:1.0},
 historia:{kind:2,density:90,tint:'#ffaa63',secondary:'#ffeac5',beam:.42,motion:.8},
 gastronomia:{kind:3,density:45,tint:'#ffd9a1',secondary:'#ff9d59',beam:.40,motion:.52},
 geografia:{kind:4,density:48,tint:'#b4fbe0',secondary:'#6bc5fb',beam:.48,motion:.73},
 atualidade:{kind:5,density:56,tint:'#a9eaff',secondary:'#f6d69d',beam:.64,motion:.72},
 cultura:{kind:0,density:42,tint:'#f7d394',secondary:'#a6dcff',beam:.58,motion:.65},
 'portugal-politico':{kind:3,density:35,tint:'#ffe3ae',secondary:'#bce8d1',beam:.56,motion:.55},
 'empresas-portuguesas':{kind:5,density:58,tint:'#a2e8ff',secondary:'#f5cf94',beam:.72,motion:.82},
 'ciencia-tecnologia':{kind:6,density:105,tint:'#8aefff',secondary:'#dbb0ff',beam:.86,motion:1.0},
 personalidades:{kind:0,density:52,tint:'#fce3a2',secondary:'#c3cfec',beam:.55,motion:.65},
 mundo:{kind:7,density:96,tint:'#c0defd',secondary:'#9ca2ee',beam:.37,motion:.62},
 desporto:{kind:1,density:155,tint:'#ffdb93',secondary:'#fff5dc',beam:1.25,motion:1.12},
 humor:{kind:8,density:98,tint:'#ffc9eb',secondary:'#ffd28e',beam:1.05,motion:.85},
 musica:{kind:9,density:64,tint:'#e3adff',secondary:'#ffc996',beam:1.13,motion:.91},
 'cinema-tv':{kind:3,density:43,tint:'#ffe7ac',secondary:'#a7e3ff',beam:.88,motion:.7},
 'desafio-visual':{kind:4,density:75,tint:'#a2fff5',secondary:'#70bafc',beam:.70,motion:.70},
 'modo-maluco':{kind:11,density:136,tint:'#d69aff',secondary:'#7dffe7',beam:.90,motion:1.0},
 trono:{kind:10,density:110,tint:'#ffe1a0',secondary:'#8af8c7',beam:1.25,motion:.78},
}
const VERT=`
attribute vec2 a_position;
varying mediump vec2 v_uv;
void main(){v_uv=a_position*.5+.5;gl_Position=vec4(a_position,0.,1.);}
`
const FRAG=`
precision mediump float;
varying mediump vec2 v_uv;
uniform sampler2D u_art,u_depth;
uniform vec2 u_size;
uniform vec3 u_tint,u_secondary;
uniform float u_time,u_beam,u_feedback,u_kind,u_motion,u_portrait,u_static;
const float ASPECT=1.7777778;
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float bell(float x,float s){return exp(-x*x/s);}
float depthAt(vec2 uv){return 7.+21.*pow(clamp(texture2D(u_depth,uv).r,0.,1.),2.2);}
vec3 beam(vec2 p,vec2 origin,vec2 target,vec3 color,float strength){
 vec2 a=target-origin;vec2 q=p-origin;
 a.x*=ASPECT;q.x*=ASPECT;
 float travel=dot(q,a)/dot(a,a);
 float spread=.007+.040*clamp(travel,0.,1.);
 float dist=length(q-a*travel);
 float light=exp(-dist*dist/(spread*spread))*smoothstep(-.05,.10,travel)*(1.-smoothstep(.72,1.20,travel));
 return color*light*strength;
}
void main(){
 vec2 screen=vec2(v_uv.x,1.-v_uv.y),uv=screen;
 float ar=u_size.x/u_size.y;
 float window=1.,fade=0.;
 if(u_portrait>.5){
   window=clamp(max(ar/ASPECT,.38),.38,.62);
   uv.y=screen.y/window;
   // Put the panorama above the question and carry a soft, unbroken floor
   // into the lower HUD, instead of zooming the landscape to a tiny crop.
   fade=smoothstep(.72,1.33,uv.y);
   uv.y=uv.y<=1.?uv.y:1.-.07*(1.-exp(-(uv.y-1.)*2.));
   float crop=max(1.,ASPECT*window/ar);
   uv.x=(uv.x-.5)/crop+.5;
 }else if(ar>ASPECT){uv.y=(uv.y-.5)*ASPECT/ar+.5;}
 else {uv.x=(uv.x-.5)*ar/ASPECT+.5;}
 uv=(uv-.5)*.972+.5;
 float t=u_time*u_motion;
 float moving=1.-u_static;
 float vortex=step(10.5,u_kind);
 float lightingMotion=moving*mix(1.,.30,vortex);
 float z=depthAt(uv);
 vec2 drift=vec2(sin(t*.24)*.0085,cos(t*.19)*.0032)*moving*(1.-vortex);
 // Perspective camera translation: close geometry moves more than the distant
 // panorama, using the camera Z value for every reprojected surface.
 vec2 reprojected=uv+drift*(28./max(z,6.)-1.);
 z=depthAt(clamp(reprojected,.002,.998));
 reprojected=uv+drift*(28./max(z,6.)-1.);
 const vec2 gate=vec2(.501,.442);
 const vec2 gateSize=vec2(.237,.276);
 vec2 spoke=(uv-gate)/gateSize;
 float r=length(spoke);
 float aperture=1.-smoothstep(.74,.97,r);
 if(vortex>.5&&moving>.5&&r<.97){
   // Perspective push and torsion affect the portal interior, not the metal arch.
   float turn=(.70*sin(t*.58+r*2.7)+.40*sin(t*.32-r*3.1))*aperture;
   mat2 twist=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
   float dolly=1.-aperture*(.10+.065*sin(t*.9-r*4.4));
   reprojected=gate+(twist*spoke)*gateSize*dolly+drift*.14;
 }
 vec3 c=texture2D(u_art,clamp(reprojected,.002,.998)).rgb;
 float l=lum(c),near=1.-smoothstep(10.,28.,z);
 vec2 p=uv;
 float sweep=.5+.5*sin(t*.71);
 vec2 spot1=vec2(.17,.18),spot2=vec2(.83,.18);
 vec2 aim1=vec2(.52+.20*sin(t*.51),.83);
 vec2 aim2=vec2(.47+.19*cos(t*.43),.83);
 float sport=step(.5,u_kind)*(1.-step(1.5,u_kind));
 float show=step(7.5,u_kind)*(1.-step(9.5,u_kind));
 float energy=step(5.5,u_kind)*(1.-step(6.5,u_kind));
 float water=step(3.5,u_kind)*(1.-step(4.5,u_kind));
 float strength=u_beam*(.47+.53*sport+.32*show+.14*energy);
 vec3 lights=beam(p,spot1,aim1,u_tint,.125*strength)+beam(p,spot2,aim2,u_secondary,.10*strength);
 // Soft sources light measured foreground surfaces; preserved highlights,
 // no flat shapes layered on top of the photographic scenery.
 float pool1=bell((p.x-.5)-.28*sin(t*.39),.035)*bell(p.y-.87,.028);
 float pool2=bell((p.x-.5)+.22*cos(t*.43),.05)*bell(p.y-.84,.04);
 c*=1.+lightingMotion*(.035*sin(t*.48)+near*(pool1*.09+pool2*.06));
 c+=lightingMotion*lights*(.35+.65*(1.-l));
 c+=lightingMotion*(u_tint*pool1+u_secondary*pool2)*near*(.037+.035*l);
 if(water>.5){
   float ripple=sin(p.x*48.+p.y*24.+t*1.1)*sin(p.x*29.-p.y*18.-t*.8);
   c+=u_secondary*max(0.,ripple)*.022*bell(p.y-.60,.13)*moving*(1.-l);
 }
 if(energy>.5){
   float current=pow(max(0.,sin(length((p-.5)*vec2(1.7,1.))*14.-t*1.3)),12.);
   c+=u_secondary*current*.035*bell(p.x-.5,.16)*moving;
 }
 if(vortex>.5&&moving>.5){
   float theta=atan(spoke.y,spoke.x+.0001);
   float bands=pow(max(0.,cos(theta*3.+log(r+.13)*8.8+t*1.95)),10.);
   float ring=pow(max(0.,cos(r*29.-t*1.42)),9.);
   float core=exp(-r*r*5.);
   c+=(u_tint*bands*.16+u_secondary*ring*.105)*aperture*(.52+.48*(1.-l));
   c+=mix(u_tint,u_secondary,.52+.4*sin(t*.75))*(.044+.024*cos(t*1.23))*core;
 }
 // Realistic slow light pulse on a correct answer; no strobing.
 c+=u_tint*u_feedback*.065*(.45+.55*near)*(1.-l);
 float vignette=1.-.22*pow(length((p-.5)*vec2(1.,.72)),1.6);
 c*=vignette;
 if(u_portrait>.5){
   float dark=smoothstep(.80,1.19,screen.y/window);
   c=mix(c,vec3(.014,.020,.025)+c*.045,dark);
 }
 gl_FragColor=vec4(clamp(c,0.,1.),1.);
}
`
/** Particles are independently moving 3D objects, projected by a perspective
 * camera. In the fragment they are occluded by the same measured scene depth. */
const P_VERT=`
precision mediump float;attribute vec4 a_seed;
uniform vec2 u_size;uniform float u_time,u_kind,u_portrait,u_motion,u_feedback;
varying mediump vec4 v_info;varying mediump float v_depth;varying mediump vec2 v_uv;
const float PI=3.14159265;
void main(){
 float a=a_seed.x,b=a_seed.y,c=a_seed.z,d=a_seed.w;
 float t=u_time*u_motion;
 float phase=fract(b+t*(.030+c*.035));
 vec3 world=vec3((a-.5)*13.,(phase-.5)*7.0,12.+c*13.);
 float kind=u_kind,life=1.;
 if(kind>0.5&&kind<1.5){
   // Stadium: genuinely expanding, falling fireworks with independent bursts.
   float burst=floor(a*6.);float epoch=floor(t*.25+burst*.49);
   float age=fract(t*.25+burst*.49);
   float theta=b*6.283;float speed=.7+2.2*c;float rad=speed*age;
   float originX=sin(burst*2.39+epoch*.72)*5.5;
   world=vec3(originX+cos(theta)*rad,1.8+sin(burst*1.71)*1.25+sin(theta)*rad-age*age*2.1,19.+d*6.);
   life=sin(clamp(age*1.08,0.,1.)*PI);
 }else if(kind>7.5&&kind<8.5){
   world=vec3((a-.5)*12.+sin(t*.72+b*18.)*.42,3.8-phase*8.,12.+c*14.);
 }else if(kind>5.5&&kind<6.5){
   float theta=a*6.283+t*(.18+c*.14);float radius=1.9+b*4.4;
   world=vec3(cos(theta)*radius,sin(theta)*radius*.56+.3,18.+sin(theta)*3.+c*5.);
 }else if(kind>6.5&&kind<7.5){
   world=vec3((a-.5)*17.+sin(t*.16+b*18.)*.19,(b-.5)*9.+cos(t*.13+a*12.)*.14,20.+c*8.);
 }else if(kind>4.5&&kind<5.5){
   world=vec3((fract(a+t*.055)-.5)*15.,(b-.5)*6.5,17.+c*10.);
 }else if(kind>3.5&&kind<4.5){
   world=vec3((a-.5)*14.+sin(t*.5+b*20.)*.45,(phase-.5)*7.,14.+c*12.);
 }else if(kind>1.5&&kind<3.5){
   world=vec3((a-.5)*13.+sin(t*.51+b*22.)*.28,-3.3+phase*6.5,10.+c*17.);
 }else if(kind>8.5&&kind<9.5){
   world=vec3((a-.5)*13.+sin(t*.2+b*18.)*.25,sin(a*12.+t*.73)*1.0+(b-.5)*4.,15.+c*11.);
 }else if(kind>9.5){
   world=vec3((a-.5)*13.+sin(t*.42+b*20.)*.4,-3.7+phase*7.7,11.+c*15.);
 }else{
   world.x+=sin(t*.42+b*20.)*.45;world.y+=sin(t*.33+a*18.)*.23;
 }
 vec2 uv=vec2(.5+world.x/(world.z*.94),.5-world.y/(world.z*.53));
 if(kind>10.5){
   // A continuous depth stream coils out of the distant aperture.
   float travel=fract(a+t*(.078+d*.032));
   float orbit=b*6.283+travel*5.2-t*.41;
   float reach=.10+.74*pow(travel,1.45);
   uv=vec2(.501,.442)+vec2(cos(orbit)*.237,sin(orbit)*.276)*reach;
   world.z=mix(18.,8.,travel);
   life=sin(travel*PI)*(.34+.66*c);
 }
 v_depth=world.z;v_uv=uv;
 float ar=u_size.x/u_size.y,window=1.;
 vec2 scr=uv;
 if(u_portrait>.5){window=clamp(max(ar/1.7777778,.38),.38,.62);float crop=max(1.,1.7777778*window/ar);scr.x=(uv.x-.5)*crop+.5;scr.y*=window;}
 else if(ar>1.7777778){scr.y=(uv.y-.5)*ar/1.7777778+.5;}
 else {scr.x=(uv.x-.5)/(ar/1.7777778)+.5;}
 gl_Position=vec4(scr.x*2.-1.,1.-scr.y*2.,0.,1.);
 float twinkle=.55+.45*sin(t*2.1+a*93.);
 float pixel=min(u_size.x,u_size.y);
 gl_PointSize=clamp((.9+d*2.3)*pixel/260.*(18./world.z),1.,9.);
 v_info=vec4(.45+twinkle*.55,life*(.30+.55*c),a,d);
}
`
const P_FRAG=`
precision mediump float;uniform sampler2D u_depth;uniform vec3 u_tint,u_secondary;
uniform float u_kind,u_feedback;varying mediump vec4 v_info;varying mediump float v_depth;varying mediump vec2 v_uv;
void main(){
 if(v_uv.x<0.||v_uv.x>1.||v_uv.y<0.||v_uv.y>1.)discard;
 float z=7.+21.*pow(clamp(texture2D(u_depth,v_uv).r,0.,1.),2.2);
 if(v_depth>z+.7)discard;
 vec2 p=gl_PointCoord-.5;float r=dot(p,p);
 float fall=exp(-r*20.)*(1.-smoothstep(.15,.26,r));
 if(u_kind>7.5&&u_kind<8.5){
   float angle=v_info.z*6.283+v_info.x*4.0;float sn=sin(angle),cs=cos(angle);
   vec2 flake=vec2(cs*p.x-sn*p.y,sn*p.x+cs*p.y);
   fall=(1.-smoothstep(.07,.20,abs(flake.x)))*(1.-smoothstep(.23,.48,abs(flake.y)))*.90;
 }
 vec3 c=mix(u_tint,u_secondary,smoothstep(.38,.75,v_info.z));
 float alpha=fall*v_info.x*v_info.y*(.72+u_feedback*.3);
 gl_FragColor=vec4(c,alpha);
}
`

type Program={program:WebGLProgram;a:number;uniforms:Record<string,WebGLUniformLocation|null>}
function program(gl:WebGLRenderingContext,vert:string,frag:string,attribute:string):Program{
 const compile=(type:number,source:string)=>{const s=gl.createShader(type);if(!s)throw Error('Shader unavailable');gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const e=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(e||'Shader compile failed')}return s}
 const v=compile(gl.VERTEX_SHADER,vert),f=compile(gl.FRAGMENT_SHADER,frag),p=gl.createProgram();if(!p)throw Error('Program unavailable')
 gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f)
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'Shader link failed')
 const uniforms:Program['uniforms']={}
 for(const k of ['u_art','u_depth','u_size','u_tint','u_secondary','u_time','u_beam','u_kind','u_motion','u_feedback','u_portrait','u_static'])uniforms[k]=gl.getUniformLocation(p,k)
 return{program:p,a:gl.getAttribLocation(p,attribute),uniforms}
}
const color=(s:string)=>[1,3,5].map(i=>parseInt(s.substring(i,i+2),16)/255) as [number,number,number]
export function createCinematicRenderer(canvas:HTMLCanvasElement,art:HTMLImageElement,depth:HTMLImageElement,design:MeritArenaDesign){
 const context=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power',preserveDrawingBuffer:false})
 if(!context)throw Error('WebGL unavailable')
 const gl:WebGLRenderingContext=context
 const look=CINEMATIC_PRESETS[design.slug];if(!look)throw Error('Cinematic preset unavailable')
 const scenery=program(gl,VERT,FRAG,'a_position'),dust=program(gl,P_VERT,P_FRAG,'a_seed')
 const quad=gl.createBuffer(),seeds=gl.createBuffer()
 gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW)
 let state=design.slug.split('').reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),1009)>>>0
 const rand=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
 const values=new Float32Array(look.density*4);for(let i=0;i<values.length;i++)values[i]=rand()
 gl.bindBuffer(gl.ARRAY_BUFFER,seeds);gl.bufferData(gl.ARRAY_BUFFER,values,gl.STATIC_DRAW)
 function texture(img:HTMLImageElement,unit:number){
  const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t)
  // Browser image rows and shader UV both use a top-left origin.
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,0)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  return t
 }
 const artTex=texture(art,0),depthTex=texture(depth,1),tint=color(look.tint),secondary=color(look.secondary)
 const set=(p:Program,time:number,portrait:boolean,feedback:number,reduced:boolean)=>{
  gl.useProgram(p.program);const u=p.uniforms
  gl.uniform1i(u.u_art,0);gl.uniform1i(u.u_depth,1)
  gl.uniform2f(u.u_size,canvas.width,canvas.height);gl.uniform3fv(u.u_tint,tint);gl.uniform3fv(u.u_secondary,secondary)
  gl.uniform1f(u.u_time,time);gl.uniform1f(u.u_motion,look.motion);gl.uniform1f(u.u_kind,look.kind);gl.uniform1f(u.u_beam,look.beam)
  gl.uniform1f(u.u_portrait,portrait?1:0);gl.uniform1f(u.u_feedback,feedback);gl.uniform1f(u.u_static,reduced?1:0)
 }
 return{
  draw(time:number,portrait:boolean,feedback:number,reduced:boolean,compact:boolean){
   if(gl.isContextLost())throw Error('WebGL context lost')
   gl.viewport(0,0,canvas.width,canvas.height);gl.disable(gl.BLEND)
   set(scenery,time,portrait,feedback,reduced)
   gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.enableVertexAttribArray(scenery.a);gl.vertexAttribPointer(scenery.a,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disableVertexAttribArray(scenery.a)
   if(!reduced){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);set(dust,time,portrait,feedback,false);gl.bindBuffer(gl.ARRAY_BUFFER,seeds);gl.enableVertexAttribArray(dust.a);gl.vertexAttribPointer(dust.a,4,gl.FLOAT,false,0,0);gl.drawArrays(gl.POINTS,0,compact?Math.ceil(look.density*.45):look.density);gl.disableVertexAttribArray(dust.a);gl.disable(gl.BLEND)}
  },
  dispose(){gl.deleteTexture(artTex);gl.deleteTexture(depthTex);gl.deleteBuffer(quad);gl.deleteBuffer(seeds);gl.deleteProgram(scenery.program);gl.deleteProgram(dust.program);gl.getExtension('WEBGL_lose_context')?.loseContext()}
 }
}
