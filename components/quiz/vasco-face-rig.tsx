'use client'
import {useEffect,useRef,useState} from 'react'
import {PRESENTER_PORTRAIT,PRESENTER_SPEECH_POSE,PRESENTER_RIG,type PresenterMoment,type PresenterAssets} from '@/lib/presenter'

type Rig={version:number;vertexCount:number;faceVertexCount:number;stride:number;vertices:number[];indices:number[]}
const VERTEX=`
precision highp float;
attribute vec3 a_rest; attribute vec3 a_open; attribute vec3 a_weights;
uniform float u_jaw,u_blink,u_yaw,u_pitch,u_breath,u_round,u_emotion;
varying vec2 v_rest,v_open; varying float v_mix;
void main(){
  float jaw=clamp(u_jaw,0.0,1.0)*a_weights.x;
  vec3 p=mix(a_rest,a_open,jaw);
  p.y=mix(p.y,a_weights.z,clamp(u_blink*a_weights.y*.94,0.0,1.0));
  // Subtle expression deformation, confined to cheeks and lip corners.
  float corner=exp(-pow((abs(p.x-.5)-.065)/.035,2.0)-pow((p.y-.46)/.045,2.0));
  p.y-=u_emotion*corner*.009;
  // Three-dimensional surface, reconstructed from facial landmarks. Project
  // a gently animated head around its anatomical centre, with neck falloff.
  vec3 d=vec3((p.x-.5)*2.0,(.365-p.y)*2.0,-p.z*2.0);
  float head=1.0-smoothstep(.53,.71,p.y);
  float yaw=u_yaw*head, pitch=u_pitch*head;
  float cy=cos(yaw),sy=sin(yaw),cx=cos(pitch),sx=sin(pitch);
  d=vec3(cy*d.x+sy*d.z,d.y,-sy*d.x+cy*d.z);
  d=vec3(d.x,cx*d.y-sx*d.z,sx*d.y+cx*d.z);
  d.x+=u_round*head*(p.x-.505)*.017;
  vec2 screen=vec2(d.x,d.y+(.5-.365)*2.0+u_breath*(1.0-head)*.003);
  gl_Position=vec4(screen,-d.z*.4,1.0);
  v_rest=a_rest.xy;v_open=a_open.xy;v_mix=jaw;
}`
const FRAGMENT=`
precision mediump float;
uniform sampler2D u_rest,u_open;
varying vec2 v_rest,v_open; varying float v_mix;
void main(){
  vec4 a=texture2D(u_rest,v_rest),b=texture2D(u_open,v_open);
  vec4 c=mix(a,b,smoothstep(0.0,.95,v_mix));
  if(c.a<.004)discard;
  gl_FragColor=c;
}`
const rigCache=new Map<string,Promise<Rig>>()
function loadRig(url:string){
  const cached=rigCache.get(url);if(cached)return cached
  const job=fetch(url,{cache:'force-cache'}).then(r=>{if(!r.ok)throw Error('rig');return r.json()}).then((r:Rig)=>{
    if(r.version!==3||r.stride!==9||r.vertexCount<900||r.vertices.length!==r.vertexCount*9||r.indices.some(i=>i<0||i>=r.vertexCount))throw Error('invalid rig')
    return r
  }).catch(e=>{rigCache.delete(url);throw e})
  rigCache.set(url,job);return job
}
function image(src:string){
  return new Promise<HTMLImageElement>((resolve,reject)=>{const i=new Image();i.decoding='async';i.onload=()=>resolve(i);i.onerror=reject;i.src=src})
}
function shader(gl:WebGLRenderingContext,type:number,src:string){
  const s=gl.createShader(type);if(!s)throw Error('shader');gl.shaderSource(s,src);gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);throw Error('shader compile')}
  return s
}
export function VascoFaceRig({mouth,round=0,speaking,reduced,moment='question',assets}:{mouth:number;round?:number;speaking:boolean;reduced:boolean;moment?:PresenterMoment;assets?:PresenterAssets}){
  const canvas=useRef<HTMLCanvasElement>(null),motion=useRef({mouth,round,speaking,reduced,moment})
  const restUrl=assets?.rest||PRESENTER_PORTRAIT,openUrl=assets?.open||PRESENTER_SPEECH_POSE,rigUrl=assets?.rig||PRESENTER_RIG
  const [ready,setReady]=useState(false)
  motion.current={mouth,round,speaking,reduced,moment}
  useEffect(()=>{
    const node=canvas.current;if(!node)return
    setReady(false)
    let disposed=false,frame=0,cleanup:()=>void=()=>{},visible=true
    const onLost=(event:Event)=>{event.preventDefault();cancelAnimationFrame(frame);setReady(false)}
    node.addEventListener('webglcontextlost',onLost)
    const gl=node.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:false,powerPreference:'low-power'})
    if(!gl){node.removeEventListener('webglcontextlost',onLost);return}
    const start=performance.now()
    const resources=async()=>{
      try{
        const [rig,rest,open]=await Promise.all([loadRig(rigUrl),image(restUrl),image(openUrl)])
        if(disposed||gl.isContextLost())return
        const vs=shader(gl,gl.VERTEX_SHADER,VERTEX),fs=shader(gl,gl.FRAGMENT_SHADER,FRAGMENT),program=gl.createProgram()
        if(!program)throw Error('program')
        gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program)
        if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('link')
        gl.useProgram(program)
        const vb=gl.createBuffer(),ib=gl.createBuffer()
        gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(rig.vertices),gl.STATIC_DRAW)
        for(const [name,offset] of [['a_rest',0],['a_open',12],['a_weights',24]] as const){
          const loc=gl.getAttribLocation(program,name);if(loc>=0){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,36,offset)}
        }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(rig.indices),gl.STATIC_DRAW)
        const textures=[rest,open].map((im,i)=>{
          const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex)
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im)
          gl.uniform1i(gl.getUniformLocation(program,i===0?'u_rest':'u_open'),i)
          return tex
        })
        const uniforms=Object.fromEntries(['jaw','blink','yaw','pitch','breath','round','emotion'].map(n=>[n,gl.getUniformLocation(program,'u_'+n)]))
        gl.clearColor(0,0,0,0);gl.disable(gl.CULL_FACE);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND)
        let smoothed=0,emotion=0,last=0,blinkAt=3.1,blinkStart=-10,blinkN=0
        const draw=(now:number)=>{
          frame=0
          if(disposed||gl.isContextLost()||!visible||document.hidden)return
          if(now-last<30){frame=requestAnimationFrame(draw);return}last=now
          const m=motion.current,t=(now-start)/1000,active=!m.reduced
          if(t>blinkAt){blinkStart=t;blinkN++;blinkAt=t+3.1+((blinkN*1.73)%2.9)}
          const blinkT=(t-blinkStart)/.17
          const blink=active&&blinkT>=0&&blinkT<=1?Math.sin(blinkT*Math.PI):0
          smoothed=active?(smoothed*.36+Math.max(0,Math.min(1,m.mouth))*.64):0
          const size=Math.max(2,Math.min(740,Math.round(node.getBoundingClientRect().width*Math.min(2,window.devicePixelRatio||1))))
          if(node.width!==size||node.height!==size){node.width=size;node.height=size;gl.viewport(0,0,size,size)}
          gl.uniform1f(uniforms.jaw,smoothed);gl.uniform1f(uniforms.blink,blink)
          gl.uniform1f(uniforms.yaw,active?Math.sin(t*.72)*.045+Math.sin(t*.31)*.014:0)
          const positive=m.moment==='correct'||m.moment==='win',negative=m.moment==='wrong'||m.moment==='loss'||m.moment==='timeout'
          emotion=active?emotion*.86+(positive?1:negative?-.5:0)*.14:0
          gl.uniform1f(uniforms.emotion,emotion)
          gl.uniform1f(uniforms.pitch,active?Math.sin(t*1.02)*.024+(positive?Math.sin(t*3)*.024:negative ? .018 : 0):0)
          gl.uniform1f(uniforms.breath,active?Math.sin(t*1.7):0)
          gl.uniform1f(uniforms.round,active?Math.sin(t*2.2)*smoothed:0)
          gl.clear(gl.COLOR_BUFFER_BIT);gl.drawElements(gl.TRIANGLES,rig.indices.length,gl.UNSIGNED_SHORT,0)
          if(!disposed)frame=requestAnimationFrame(draw)
        }
        const wake=()=>{if(!frame&&visible&&!document.hidden)frame=requestAnimationFrame(draw)}
        const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;if(visible)wake();else{cancelAnimationFrame(frame);frame=0}})
        observer?.observe(node)
        document.addEventListener('visibilitychange',wake)
        cleanup=()=>{observer?.disconnect();document.removeEventListener('visibilitychange',wake);textures.forEach(t=>gl.deleteTexture(t));gl.deleteBuffer(vb);gl.deleteBuffer(ib);gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs)}
        setReady(true);wake()
      }catch{if(!disposed)setReady(false)}
    }
    void resources()
    return()=>{disposed=true;cancelAnimationFrame(frame);node.removeEventListener('webglcontextlost',onLost);cleanup()}
  },[restUrl,openUrl,rigUrl])
  return <canvas ref={canvas} aria-hidden="true" data-renderer={ready?'webgl':'fallback'} style={{position:'absolute',inset:0,width:'100%',height:'100%',opacity:ready?1:0,zIndex:2}}/>
}
