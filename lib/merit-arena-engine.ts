import type { MeritArenaDesign } from './merit-arenas'

/** Dependency-free real-time 3D renderer: polygon meshes, perspective camera,
 * material lighting, independently animated objects and depth-sorted faces.
 * Canvas 2D is used only as the rasterizer, so the scenes also run without WebGL. */
type V=[number,number,number]
type RGB=[number,number,number]
type Face={points:V[];color:RGB;metal:number;glow:number}
type Motion={yaw?:number;roll?:number;rollSpin?:number;spin?:number;bob?:number;phase?:number;pivot?:V;orbit?:number}
type Part={faces:Face[];motion:Motion}
export type MeritScene={parts:Part[];seed:number}
type Ink=string
const TAU=Math.PI*2
const gold='#f4bf57', pale='#ffe8b0', bronze='#ac733a', steel='#9dc4db', dark='#182a36', glass='#1f83ae', white='#f0f9f5'
const add=(a:V,b:V):V=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
const sub=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const mul=(a:V,b:number):V=>[a[0]*b,a[1]*b,a[2]*b]
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const norm=(a:V):V=>mul(a,1/(Math.hypot(...a)||1))
const rgb=(hex:string):RGB=>[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)]
const clamp=(n:number,min=0,max=255)=>Math.max(min,Math.min(max,n))
const rotate=(v:V,rx=0,ry=0,rz=0):V=>{
  let [x,y,z]=v
  if(rx){const s=Math.sin(rx),c=Math.cos(rx);[y,z]=[y*c-z*s,y*s+z*c]}
  if(ry){const s=Math.sin(ry),c=Math.cos(ry);[x,z]=[x*c+z*s,z*c-x*s]}
  if(rz){const s=Math.sin(rz),c=Math.cos(rz);[x,y]=[x*c-y*s,x*s+y*c]}
  return [x,y,z]
}
const point=(x:number,y:number,z:number):V=>[x,y,z]
type ColorFn=(i:number,j:number)=>Ink
class Sculpture {
  parts:Part[]=[]
  private faces:Face[]=[]
  part(motion:Motion={},draw:(m:Sculpture)=>void){const old=this.faces;this.faces=[];draw(this);if(this.faces.length)this.parts.push({faces:this.faces,motion});this.faces=old}
  face(points:V[],ink:Ink,metal=.72,glow=0){if(points.length>=3)this.faces.push({points,color:rgb(ink),metal,glow})}
  box(x:number,y:number,z:number,w:number,h:number,d:number,ink:Ink,metal=.65,glow=0,rx=0,ry=0,rz=0){
    const p:V[]=[]
    for(const zz of [-1,1])for(const yy of [-1,1])for(const xx of [-1,1])p.push(add([x,y,z],rotate([xx*w/2,yy*h/2,zz*d/2],rx,ry,rz)))
    for(const n of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3]])this.face(n.map(i=>p[i]),ink,metal,glow)
  }
  lathe(center:V,profile:[number,number][],ink:Ink|ColorFn,n=24,metal=.8,glow=0,rx=0,ry=0,rz=0){
    const rings=profile.map(([r,y])=>Array.from({length:n},(_,i)=>add(center,rotate([r*Math.cos(i*TAU/n),y,r*Math.sin(i*TAU/n)],rx,ry,rz))))
    for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){
      const k=(i+1)%n;this.face([rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i]],typeof ink==='function'?ink(i,j):ink,metal,glow)
    }
  }
  cylinder(x:number,y:number,z:number,r:number,h:number,ink:Ink,n=24,metal=.8,glow=0){this.lathe([x,y,z],[[0,-h/2],[r,-h/2],[r,h/2],[0,h/2]],ink,n,metal,glow)}
  sphere(x:number,y:number,z:number,r:number,ink:Ink|ColorFn,n=24,rings=12,metal=.5,glow=0){
    this.lathe([x,y,z],Array.from({length:rings+1},(_,j)=>[Math.sin(j*Math.PI/rings)*r,-Math.cos(j*Math.PI/rings)*r]),ink,n,metal,glow)
  }
  torus(center:V,r:number,tube:number,ink:Ink,n=36,rx=0,ry=0,rz=0,glow=0,metal=.85){
    const sides=6
    const rings=Array.from({length:n},(_,i)=>Array.from({length:sides},(_,j)=>{const a=i*TAU/n,b=j*TAU/sides;return add(center,rotate([(r+tube*Math.cos(b))*Math.cos(a),tube*Math.sin(b),(r+tube*Math.cos(b))*Math.sin(a)],rx,ry,rz))}))
    for(let i=0;i<n;i++)for(let j=0;j<sides;j++)this.face([rings[i][j],rings[(i+1)%n][j],rings[(i+1)%n][(j+1)%sides],rings[i][(j+1)%sides]],ink,metal,glow)
  }
  beam(a:V,b:V,r:number,ink:Ink,n=8,metal=.85,glow=0){
    const axis=norm(sub(b,a)),u=norm(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:[0,1,0])),v=cross(axis,u)
    const ring=(p:V)=>Array.from({length:n},(_,i)=>add(p,add(mul(u,Math.cos(i*TAU/n)*r),mul(v,Math.sin(i*TAU/n)*r))))
    const p=ring(a),q=ring(b);for(let i=0;i<n;i++)this.face([p[i],q[i],q[(i+1)%n],p[(i+1)%n]],ink,metal,glow)
    this.face(p,ink,metal,glow);this.face(q,ink,metal,glow)
  }
  extrude(center:V,outline:[number,number][],depth:number,ink:Ink,edge=ink,metal=.78,rz=0,ry=0){
    const front=outline.map(([x,y])=>add(center,rotate([x,y,depth/2],0,ry,rz))),back=outline.map(([x,y])=>add(center,rotate([x,y,-depth/2],0,ry,rz)))
    this.face(front,ink,metal);this.face([...back].reverse(),ink,metal)
    for(let i=0;i<front.length;i++){const j=(i+1)%front.length;this.face([front[i],front[j],back[j],back[i]],edge,metal)}
  }
  radialDisk(center:V,r:number,thickness:number,ink:Ink,edge:Ink,n=32,rx=Math.PI/2){
    this.lathe(center,[[0,-thickness/2],[r*.92,-thickness/2],[r,-thickness*.25],[r,thickness*.25],[r*.92,thickness/2],[0,thickness/2]],(i,j)=>j===0||j===4?ink:edge,n,.9,0,rx)
  }
}
function pedestal(m:Sculpture,d:MeritArenaDesign,royal=false){
  m.part({},a=>{
    a.lathe([0,-1.62,0],[[0,-.18],[2.12,-.18],[2.27,-.11],[2.27,.04],[2.04,.10],[1.9,.13],[0,.13]],royal?'#5c3223':'#20333b',40,.85)
    a.lathe([0,-1.48,0],[[0,-.08],[1.82,-.08],[1.92,-.03],[1.92,.025],[1.7,.06],[0,.06]],royal?gold:steel,40,.9)
    a.torus([0,-1.52,0],2.08,.035,royal?gold:d.primary,48,0,0,0,.7)
    a.torus([0,-1.405,0],1.67,.022,d.secondary,36,0,0,0,.8)
    for(let i=0;i<12;i++){
      const t=i*TAU/12
      a.box(2.15*Math.sin(t),-1.55,2.15*Math.cos(t),.13,.09,.13,i%3===0?gold:d.primary,.65,.7,0,t)
    }
  })
}
function cup(a:Sculpture,y=-.1,scale=1,ink=gold){
  const k=(r:number,h:number):[number,number]=>[r*scale,h*scale]
  a.lathe([0,y,0],[[0,-1.3],[.58,-1.3],[.65,-1.22],[.52,-1.12],[.2,-1.05],[.16,-.7],[.43,-.54],[.74,-.2],[.86,.45],[.8,.57],[.71,.56],[.65,.43],[.55,-.14],[.28,-.38],[0,-.4]].map(([r,h])=>k(r,h)),ink,28,.98)
  for(const s of [-1,1]){
    let prev:V|undefined
    for(let i=0;i<=12;i++){const t=i*Math.PI/12;const p:V=[s*(.68+.54*Math.sin(t))*scale,y+(.5-.93*i/12)*scale,0];if(prev)a.beam(prev,p,.09*scale,ink,8,.95);prev=p}
  }
  a.torus([0,y+.54*scale,0],.78*scale,.04*scale,pale,30)
}
function armillary(m:Sculpture,d:MeritArenaDesign,center:V=[0,.23,0],r=1.02){
  m.part({spin:.24,pivot:center},a=>{
    a.sphere(...center,r,(i,j)=>j<3||j>8?'#227c62':(i%8<3?'#1f9b68':'#15554c'),28,13,.83)
    for(let i=0;i<6;i++)a.torus(center,r*1.013,.018,i%2?d.secondary:pale,40,Math.PI/2,i*Math.PI/6,0,.25)
    for(const dy of [-.54,0,.54])a.torus(add(center,[0,r*dy,0]),r*Math.sqrt(1-dy*dy)*1.015,.018,d.secondary,36,0,0,0,.38)
    const shield:[number,number][]=[[-.34,.43],[.34,.43],[.32,-.1],[0,-.47],[-.32,-.1]]
    a.extrude(add(center,[0,0,r*.98]),shield,.055,'#f8e6ac',gold,.9)
    a.box(center[0],center[1]+.06,center[2]+r*1.03,.15,.45,.04,'#1a5b88',.6)
    a.box(center[0],center[1]+.06,center[2]+r*1.03,.46,.15,.04,'#1a5b88',.6)
    for(const [x,y] of [[0,0],[.15,.06],[-.15,.06],[0,.21],[0,-.11]])a.sphere(center[0]+x,center[1]+y,center[2]+r*1.08,.038,white,8,5,.3,.2)
  })
  for(const [rx,rz,speed] of [[Math.PI/2,0,.18],[.25,.78,-.29],[.25,-.78,.23]]){
    m.part({spin:speed,pivot:center},a=>{a.torus(center,r*1.32,.072,gold,42,rx,0,rz,0,.95);a.torus(center,r*1.39,.015,pale,42,rx,0,rz,.65)})
  }
}
function tower(a:Sculpture,x:number,z:number,y:number,h:number,w:number,ink:Ink,accent:Ink,castle=false){
  a.box(x,y+h/2,z,w,h,w*.82,ink,.65)
  a.box(x,y+h,z,w*1.05,.08,w*.86,accent,.88,.18)
  for(let f=.21;f<h-.12;f+=.27){
    a.box(x,y+f,z+w*.424,w*.7,.045,.02,accent,.5,.75)
    if(!castle)a.box(x+w*.51,y+f,z,.025,.04,w*.62,accent,.5,.6)
  }
  if(castle)for(let k=-1;k<=1;k++)for(let l=-1;l<=1;l++)if(Math.abs(k)+Math.abs(l)>=1)a.box(x+k*w*.35,y+h+.13,z+l*w*.28,w*.19,.28,w*.19,bronze,.6)
}
function sword(a:Sculpture,x:number,y:number,z:number,angle:number){
  const outline:[number,number][]=[[-.09,-.86],[.09,-.86],[.14,.86],[0,1.22],[-.14,.86]]
  a.extrude([x,y,z],outline,.06,steel,pale,.95,angle)
  a.extrude(add([x,y,z],rotate([0,-.77,0],0,0,angle)),[[-.42,-.07],[.42,-.07],[.39,.08],[-.39,.08]],.12,gold,bronze,.95,angle)
  a.box(...add([x,y,z],rotate([0,-1.08,0],0,0,angle)),.14,.45,.14,'#713c22',.45,0,0,0,angle)
}
function trefoil(a:Sculpture,x:number,y:number,z:number,r:number,color:Ink){
  const outline:[number,number][]=[]
  for(let i=0;i<48;i++){const t=i*TAU/48,rad=r*(.76+.22*Math.cos(8*t));outline.push([Math.cos(t)*rad,Math.sin(t)*rad])}
  a.extrude([x,y,z],outline,.12,color,gold,.75)
}
function crown(a:Sculpture,center:V,r=1.1){
  a.lathe(center,[[r*.73,-.25],[r,-.15],[r,.03],[r*.94,.12],[r*.78,.10],[r*.72,-.15]],gold,36,.99)
  a.torus(add(center,[0,-.16,0]),r*.92,.05,pale,36)
  for(let i=0;i<8;i++){
    const t=i*TAU/8,base:V=add(center,[Math.sin(t)*r*.9,0,Math.cos(t)*r*.9])
    const top=add(center,[Math.sin(t)*r*.75,.59*r,Math.cos(t)*r*.75])
    a.beam(base,top,.09*r,gold,8,.98)
    a.sphere(...top,.105*r,i%2===0?'#62f2b1':'#f46b65',12,7,.6,.35)
    a.sphere(...add(base,[0,-.035,0]),.095*r,i%2===0?'#c73d4f':'#65efb9',10,6,.5,.35)
  }
  for(const angle of [0,Math.PI/2]){
    let prev:V|undefined
    for(let i=0;i<=16;i++){const q=i*Math.PI/16;const p=add(center,rotate([Math.cos(q)*r*.84,.03+Math.sin(q)*r*.8,0],0,angle));if(prev)a.beam(prev,p,.05*r,gold,7,.93);prev=p}
  }
  a.sphere(...add(center,[0,r*.83,0]),.14*r,pale,14,9,.9,.3)
  a.box(...add(center,[0,r*1.0,0]),.08*r,.28*r,.08*r,gold,.9)
  a.box(...add(center,[0,r*1.04,0]),.23*r,.08*r,.08*r,gold,.9)
}
function terrain(a:Sculpture){
  const height=(x:number,z:number)=>-.9+1.9*Math.exp(-((x+.4)**2+(z-.15)**2)*1.45)+1.2*Math.exp(-((x-.75)**2+(z+.6)**2)*3)+.12*Math.sin(x*5+z*2)*Math.cos(z*4)
  const n=19
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const x=-1.8+i*3.6/n,z=-1.55+j*3.1/n,x1=x+3.6/n,z1=z+3.1/n
    if((x+.1)**2/3.3+z*z/2.5>1)continue
    const p:V[]=[[x,height(x,z),z],[x1,height(x1,z),z],[x1,height(x1,z1),z1],[x,height(x,z1),z1]]
    const h=(p[0][1]+p[2][1])/2,ink=h>.65?'#dce8df':h>.17?'#648d69':h>-.35?'#42a466':'#236e70'
    a.face([p[0],p[1],p[2]],ink,.2);a.face([p[0],p[2],p[3]],ink,.2)
  }
}
function orbitPoints(a:Sculpture,d:MeritArenaDesign,r=1.55){
  for(let i=0;i<8;i++){const t=i*TAU/8;a.sphere(Math.cos(t)*r,.45*Math.sin(t*2),Math.sin(t)*r,.08,i%2===0?d.primary:d.secondary,10,6,.6,.8)}
}
export function buildMeritScene(d:MeritArenaDesign):MeritScene{
  const m=new Sculpture(),p=d.primary,s=d.secondary
  pedestal(m,d,d.slug==='trono')
  switch(d.slug){
    case 'portugal': armillary(m,d);break
    case 'futebol-portugues':
      m.part({yaw:.24,bob:.055},a=>cup(a,.15,1.04))
      m.part({spin:.58,bob:.12,pivot:[0,1.05,0]},a=>{
        a.sphere(0,1.1,0,.61,(i,j)=>((i+Math.floor(j/2)*3)%7<2)?'#172b26':'#eaf4e7',24,12,.52)
        a.torus([0,1.1,0],.64,.019,gold,32,Math.PI/3,0,.5,.7)
      })
      break
    case 'historia':
      m.part({yaw:.20},a=>{
        a.box(0,-1.25,0,2.5,.28,1.6,bronze,.83)
        a.box(0,-.62,0,1.96,1.14,1.14,'#a7794a',.6)
        for(const x of [-1,1])for(const z of [-.67,.67])tower(a,x,z,-1.13,1.8,.64,'#ac8150',p,true)
        tower(a,0,-.35,-1,2.12,.93,'#be9258',p,true)
        a.extrude([0,-.65,.60],[[-.35,-.53],[.35,-.53],[.35,.2],[0,.52],[-.35,.2]],.06,'#322820',gold)
      })
      m.part({yaw:-.15,bob:.07},a=>{sword(a,-.88,1.06,-.53,-.63);sword(a,.88,1.06,-.53,.63)})
      break
    case 'gastronomia':
      m.part({yaw:.35},a=>{
        a.lathe([0,-1.13,0],[[0,-.1],[1.71,-.1],[1.8,-.04],[1.7,.08],[1.48,.11],[0,.11]],p,42,.95)
        a.lathe([0,-.11,0],[[0,-.94],[1.25,-.94],[1.27,-.81],[1.22,-.52],[1.03,-.12],[.73,.19],[.32,.43],[.12,.45],[0,.45]],gold,40,.98)
        a.torus([0,.44,0],.16,.06,pale,26,Math.PI/2)
        a.torus([0,-1,0],1.36,.04,white,38)
        for(const k of [-1,1]){
          a.beam([k*1.48,-1.0,.62],[k*1.48,-.98,-.65],.055,pale,10)
          if(k===-1)for(let i=-1;i<=1;i++)a.beam([k*1.48+i*.09,-.98,-.65],[k*1.48+i*.09,-.98,-.99],.018,pale,6)
          else a.extrude([k*1.48,-.98,-.78],[[-.09,-.1],[.09,-.1],[.09,.34],[-.07,.42]],.08,steel,pale,.9,0,0)
        }
      })
      m.part({spin:-.2,bob:.08},a=>{for(let i=0;i<4;i++){const t=i*TAU/4;a.sphere(Math.cos(t)*1.55,-.72,Math.sin(t)*1.55,.18,i%2?'#f3bf4b':'#ae3f32',14,8,.4)}})
      break
    case 'geografia':
      m.part({yaw:.38,bob:.045},a=>{a.cylinder(0,-1.01,0,1.75,.10,'#187e99',48,.75,.2);terrain(a);a.torus([0,-.93,0],1.78,.035,p,44,0,0,0,.7)})
      m.part({spin:.2,pivot:[0,.9,0]},a=>{a.torus([0,.9,0],1.72,.035,pale,38,Math.PI/2,0,0,.3);a.extrude([0,.9,0],[[0,1.18],[.21,.1],[0,-.2],[-.21,.1]],.08,gold,pale,.9);a.extrude([0,.9,0],[[0,-1.18],[.21,-.1],[0,.2],[-.21,-.1]],.07,s,steel,.8)})
      break
    case 'atualidade':
      m.part({spin:.4,pivot:[0,.47,0]},a=>{
        a.sphere(0,.47,0,.9,(i,j)=>((i*3+j*5)%11<4)?'#277e9c':'#183953',26,13,.82)
        for(let i=0;i<5;i++)a.torus([0,.47,0],.916,.021,p,35,Math.PI/2,i*Math.PI/5,0,.8)
        for(const h of [-.54,0,.54])a.torus([0,.47+h,0],Math.sqrt(.9*.9-h*h),.021,p,32,0,0,0,.7)
      })
      m.part({yaw:.27},a=>{for(const side of [-1,1])for(let i=0;i<4;i++){const y=-.8+i*.3;a.box(side*(1.3+i*.06),y,-.1,.64,.18,.12,'#28576c',.75,.15,0,side*.4);a.box(side*(1.3+i*.06),y,.04,.48,.034,.02,i%2?s:p,.6,.85)}a.lathe([0,-1,0],[[0,-.32],[.55,-.32],[.5,-.22],[.14,.3],[0,.3]],steel,24)})
      m.part({spin:-.32},a=>a.torus([0,.43,0],1.32,.052,p,40,.42,0,.5,.7))
      break
    case 'cultura':
      m.part({yaw:.22,roll:.13,pivot:[0,.23,0]},a=>{
        a.radialDisk([0,.23,0],1.33,.23,'#edf5e6',gold,48)
        a.torus([0,.23,.15],1.22,.045,steel,48,Math.PI/2)
        for(let i=0;i<8;i++){
          const t=i*TAU/8
          a.extrude([Math.sin(t)*.77,.23+Math.cos(t)*.77,.18],[[-.23,0],[0,.39],[.23,0],[0,-.23]],.07,i%2?'#3978ba':'#153e79',p,.8,-t)
          a.sphere(Math.sin(t+Math.PI/8)*1.04,.23+Math.cos(t+Math.PI/8)*1.04,.20,.082,gold,12,8,.9)
        }
        trefoil(a,0,.23,.24,.49,'#1b528f');a.sphere(0,.23,.37,.11,gold,16,8,.9)
      })
      m.part({spin:.20},a=>{orbitPoints(a,d,1.68);a.torus([0,.22,0],1.66,.025,gold,44,.78,0,.2,.6)})
      break
    case 'portugal-politico':
      m.part({yaw:.26},a=>{
        a.lathe([0,-.75,0],[[0,-.63],[.66,-.63],[.7,-.5],[.49,-.43],[.24,-.31],[.15,1.38],[.25,1.42],[0,1.46]],gold,28,.98)
        a.sphere(0,.78,0,.16,pale,20,10,.92)
        a.box(0,-1.25,0,1.5,.17,1.2,bronze,.85)
      })
      m.part({yaw:.26,roll:.09,pivot:[0,.67,0],phase:.7},a=>{
        a.beam([-1.38,.68,0],[1.38,.68,0],.065,gold,12,.97)
        for(const k of [-1,1]){
          a.sphere(k*1.36,.68,0,.105,pale,14,7,.9)
          for(let i=0;i<3;i++){const t=i*TAU/3;a.beam([k*1.36,.65,0],[k*1.36+Math.cos(t)*.51,-.34,Math.sin(t)*.51],.018,pale,6,.83)}
          a.lathe([k*1.36,-.37,0],[[0,-.14],[.27,-.1],[.51,.03],[.56,.12],[.51,.14],[.41,.03],[0,0]],gold,28,.98)
        }
      })
      break
    case 'empresas-portuguesas':
      m.part({yaw:.3},a=>{
        for(let i=0;i<7;i++){
          const x=(i-3)*.51,z=(i%2===0?.34:-.38),h=.65+(i===3?1.90:((i*7)%5)*.24)
          tower(a,x,z,-1.37,h,.43,i%2?'#31556d':'#496d80',p)
        }
        a.beam([-1.5,-.27,.92],[-.7,.11,.92],.035,s,8,.8,.8);a.beam([-.7,.11,.92],[.02,.04,.92],.035,s,8,.8,.8);a.beam([.02,.04,.92],[.83,.93,.92],.035,s,8,.8,.8);a.beam([.83,.93,.92],[1.55,1.35,.92],.035,s,8,.8,.8)
        a.extrude([1.54,1.35,.92],[[-.23,-.09],[.19,.18],[.16,-.27]],.06,s,pale,.8)
      })
      m.part({spin:-.2},a=>{for(let i=0;i<3;i++)a.torus([0,-.75+i*.58,0],1.78,.016,i%2?s:p,40,0,0,0,.85)})
      break
    case 'ciencia-tecnologia':
      m.part({spin:.5,bob:.09,pivot:[0,.3,0]},a=>{
        a.sphere(0,.3,0,.61,(i,j)=>(i+j)%3===0?p:'#587ed8',24,12,.65,.55)
        a.sphere(0,.3,0,.3,white,12,6,.35,.9)
      })
      for(const [rx,rz,rate] of [[1.1,0,.67],[1.2,1.02,-.48],[.5,-.9,.38]]){
        const center:V=[0,.3,0]
        m.part({spin:rate,pivot:center},a=>{a.torus(center,1.42,.042,p,44,rx,0,rz,.8);a.sphere(...add(center,rotate([1.42,0,0],rx,0,rz)),.16,s,16,9,.62,.9)})
      }
      break
    case 'personalidades':
      m.part({yaw:.30,bob:.03},a=>{
        a.lathe([0,-1.10,0],[[0,-.23],[.69,-.23],[.69,-.05],[.47,-.02],[.47,.16],[0,.16]],gold,30,.97)
        a.lathe([0,-.55,0],[[0,-.36],[.66,-.32],[.86,-.18],[.72,.04],[.28,.25],[.23,.38],[0,.4]],bronze,26,.8)
        a.lathe([0,.23,0],[[0,-.43],[.25,-.43],[.36,-.27],[.43,.04],[.43,.28],[.31,.45],[.14,.54],[0,.54]],gold,28,.95)
        a.extrude([0,.23,.36],[[-.065,-.10],[.075,-.10],[.02,.13],[-.02,.15]],.07,bronze,gold,.82)
        a.box(-.15,.34,.4,.10,.018,.025,bronze,.7);a.box(.15,.34,.4,.10,.018,.025,bronze,.7)
        a.torus([0,.61,0],.43,.025,bronze,30)
        for(const side of [-1,1])for(let i=0;i<7;i++){
          const t=i*.18;const x=side*(1.08-.44*Math.cos(t)),y=-.3+1.43*Math.sin(t)
          a.extrude([x,y,.23],[[-.08,0],[0,.28],[.11,0],[0,-.10]],.05,p,gold,.9,side*(.8+t))
        }
      })
      m.part({spin:.18},a=>a.torus([0,.15,0],1.51,.032,s,44,Math.PI/2,0,.16,.5))
      break
    case 'mundo':
      m.part({spin:.28,pivot:[0,.27,0]},a=>{
        a.sphere(0,.27,0,1.10,(i,j)=>{const f=Math.sin(i*.48+j*.39)+Math.cos(j*.71-i*.22)+Math.sin(i*.25-j*.6);return f>.55?'#54a577':j<2||j>12?'#c8dce2':'#285b9c'},36,15,.55)
        for(let i=0;i<6;i++)a.torus([0,.27,0],1.114,.012,p,40,Math.PI/2,i*Math.PI/6,0,.3)
        for(const k of [-.7,-.35,0,.35,.7])a.torus([0,.27+k,0],Math.sqrt(1.1**2-k*k),.012,p,36,0,0,0,.35)
      })
      m.part({spin:-.35,pivot:[0,.27,0]},a=>{a.torus([0,.27,0],1.52,.035,pale,48,.5,0,.43,.65);a.sphere(1.36,.3,.55,.18,pale,18,8,.75,.25);a.box(-1.32,.34,-.6,.24,.18,.24,gold,.83);a.box(-1.32,.34,-.6,.7,.035,.16,p,.8,.5)})
      break
    case 'desporto':
      m.part({yaw:.24},a=>{
        a.lathe([0,-.3,0],[[0,-1.05],[.48,-1.05],[.52,-.96],[.35,-.86],[.22,-.25],[.32,.35],[.65,.59],[.62,.73],[.47,.73],[.35,.5],[0,.43]],gold,30,.98)
        a.torus([0,.4,0],.51,.048,pale,32)
      })
      m.part({spin:.7,bob:.11,pivot:[0,.68,0]},a=>{
        for(let i=0;i<5;i++){const t=i*TAU/5;a.extrude([Math.cos(t)*.13,.88,Math.sin(t)*.13],[[-.21,-.36],[.22,-.36],[.34,-.03],[.1,.24],[.03,.71],[-.16,.34],[-.3,.04]],.10,i%2?s:'#ffb848',gold,.65,t*.25)}
      })
      m.part({spin:.21,pivot:[0,-.2,0]},a=>{for(let i=0;i<3;i++){const t=i*TAU/3;const pos:V=[Math.cos(t)*1.35,-.28,Math.sin(t)*1.35];a.radialDisk(pos,.36,.15,[gold,steel,'#b67a46'][i],pale,28);a.torus(add(pos,[0,0,.10]),.27,.035,pale,24,Math.PI/2);a.beam(add(pos,[-.12,.32,0]),add(pos,[.12,.61,0]),.035,'#b15446',7)}})
      break
    case 'humor':
      m.part({yaw:.37,bob:.13,roll:.08,pivot:[0,.22,0]},a=>{
        const mask:[number,number][]=[[-.86,.69],[-.64,.94],[0,.80],[.64,.94],[.86,.69],[.86,.0],[.61,-.58],[0,-.83],[-.61,-.58],[-.86,0]]
        a.extrude([0,.2,0],mask,.39,p,gold,.86)
        for(const k of [-1,1]){
          a.extrude([k*.36,.51,.22],[[-.21,0],[0,.14],[.21,0],[0,-.09]],.075,'#34283d',s,.52,k*.1)
          a.sphere(k*.55,.08,.23,.115,s,14,8,.45,.3)
        }
        a.extrude([0,-.03,.23],[[-.51,.13],[0,-.04],[.51,.13],[.38,-.2],[.12,-.36],[-.12,-.36],[-.38,-.2]],.08,'#442e40',bronze,.5)
        a.extrude([0,-.02,.29],[[-.37,.06],[0,-.04],[.37,.06],[.24,-.1],[-.24,-.1]],.03,white,white,.4)
      })
      m.part({spin:.58,pivot:[0,.25,0]},a=>{for(let i=0;i<5;i++){const t=i*TAU/5;a.sphere(Math.cos(t)*1.43,.35+.65*Math.sin(t*2),Math.sin(t)*1.43,.18,[p,s,'#77e6ce','#7ba8ff','#f8a365'][i],18,9,.62,.18)}})
      break
    case 'musica':
      m.part({yaw:.31,bob:.09,roll:.09,pivot:[0,.05,0]},a=>{
        const outline:[number,number][]=[]
        for(let i=0;i<48;i++){const t=i*TAU/48;const y=.89*Math.cos(t),r=.82*(.82-.23*Math.cos(t));outline.push([Math.sin(t)*r,y])}
        a.extrude([0,-.45,0],outline,.31,'#bd8844',gold,.9)
        a.extrude([0,-.45,.17],outline.map(([x,y])=>[x*.94,y*.94]),.04,'#e3b976',bronze,.64)
        a.radialDisk([0,-.30,.22],.26,.04,'#2c251e',bronze,28)
        a.torus([0,-.3,.25],.28,.022,pale,35,Math.PI/2)
        a.box(0,.54,0,.18,1.49,.18,'#84552c',.65)
        a.extrude([0,1.37,0],[[-.24,-.19],[.24,-.19],[.29,.17],[0,.42],[-.29,.17]],.23,gold,bronze,.86)
        for(let i=-2;i<=2;i++){a.beam([i*.036,-1.01,.26],[i*.036,1.4,.15],.008,white,5,.45,.65);a.box(i*.03,1.40,.13,.04,.04,.12,pale,.82)}
        for(let j=0;j<9;j++)a.box(0,.2+j*.105,.11,.20,.015,.025,pale,.85)
        a.box(0,-1.01,.26,.38,.07,.07,bronze,.9)
      })
      m.part({spin:-.27},a=>{for(let i=0;i<3;i++)a.torus([0,-.6+i*.54,0],1.46,.022,i%2?p:s,44,.34,0,.25,.7)})
      break
    case 'cinema-tv':
      m.part({yaw:.34,bob:.05},a=>{
        a.box(0,-.15,0,1.53,1.06,.78,'#3b4a57',.8)
        a.box(0,-.15,.41,1.3,.79,.07,'#697885',.7)
        a.lathe([.17,-.16,.67],[[0,-.26],[.39,-.26],[.47,-.12],[.47,.31],[.36,.39],[0,.39]],gold,32,.92,0,Math.PI/2)
        a.radialDisk([.17,-.16,1.08],.36,.12,'#287b9c',steel,32)
        a.torus([.17,-.16,1.16],.28,.027,p,34,Math.PI/2,0,0,.6)
        a.box(0,-.88,0,.9,.3,.63,bronze,.88)
      })
      for(const k of [-1,1])m.part({spin:0,rollSpin:.62*k,pivot:[k*.60,.81,0],yaw:.25},a=>{
        a.radialDisk([k*.60,.81,0],.56,.19,'#9b7952',gold,32)
        for(let i=0;i<5;i++){const t=i*TAU/5;a.radialDisk([k*.60+Math.cos(t)*.35,.81+Math.sin(t)*.35,.12],.11,.03,'#26323a',bronze,14)}
        a.sphere(k*.60,.81,.15,.10,pale,16,8,.88)
      })
      m.part({spin:.30},a=>{
        for(let i=0;i<16;i++){const t=i*TAU/16;a.box(Math.sin(t)*1.75,-.7+.13*Math.cos(t*2),Math.cos(t)*1.75,.37,.26,.045,i%2?'#7c5c37':gold,.8,0,t);a.box(Math.sin(t)*1.77,-.7+.13*Math.cos(t*2),Math.cos(t)*1.77,.26,.15,.026,'#142d37',.4,.2,0,t)}
      })
      break
    case 'desafio-visual':
      m.part({yaw:.34,bob:.065,pivot:[0,.22,0]},a=>{
        a.radialDisk([0,.22,0],1.19,.66,'#24435d',steel,48)
        a.torus([0,.22,.38],1.06,.07,steel,44,Math.PI/2)
        a.torus([0,.22,.43],.90,.036,p,44,Math.PI/2,0,0,.85)
        a.sphere(0,.22,.43,.70,glass,30,15,.95,.18)
        a.torus([0,.22,1.04],.30,.034,s,30,Math.PI/2,0,0,.75)
        a.radialDisk([0,.22,1.02],.22,.055,'#101d33',pale,30)
      })
      m.part({spin:0,roll:.28,yaw:.34,pivot:[0,.22,0]},a=>{
        for(let i=0;i<8;i++){const t=i*TAU/8;const sh:[number,number][]=[[-.27,.13],[.13,.12],[.40,.62],[.06,.86],[-.20,.69]];a.extrude([Math.sin(t)*.32,.22+Math.cos(t)*.32,.64],sh,.035,i%2?'#3b7590':'#72adc0',steel,.72,-t)}
      })
      break
    case 'modo-maluco':
      for(let i=0;i<3;i++){
        const t=i*TAU/3,center:V=[Math.cos(t)*.95,.26+Math.sin(t)*.6,Math.sin(t)*.64]
        m.part({spin:.55+i*.23,bob:.15,roll:.22,pivot:center,phase:t},a=>{
          a.box(...center,.83,.83,.83,[p,s,gold][i],.9,0,.3,.4,.2)
          for(let j=-1;j<=1;j++)a.sphere(center[0]+j*.22,center[1],center[2]+.45,.08,'#251d44',12,6,.6,.1)
        })
      }
      for(const [rx,rz,v] of [[.9,.2,.43],[1.2,-.77,-.34]])m.part({spin:v},a=>a.torus([0,.22,0],1.69,.06,rx===.9?p:s,38,rx,0,rz,.85))
      break
    case 'trono':
      m.part({yaw:.21},a=>{
        a.box(0,-1.23,0,2.5,.28,1.63,bronze,.94)
        a.box(0,-1.07,.15,1.62,.28,1.37,gold,.98)
        a.box(0,-.76,.18,1.32,.3,.95,'#962f35',.55)
        a.extrude([0,.03,-.48],[[-.88,-1.03],[.88,-1.03],[.88,.80],[.64,1.05],[0,1.30],[-.64,1.05],[-.88,.8]],.43,gold,bronze,.98)
        a.extrude([0,.00,-.22],[[-.64,-.83],[.64,-.83],[.64,.65],[.42,.85],[0,1.02],[-.42,.85],[-.64,.65]],.10,'#641d29',pale,.62)
        for(const k of [-1,1]){
          a.lathe([k*.95,-.2,.2],[[0,-.96],[.21,-.96],[.24,-.8],[.16,-.7],[.13,.26],[.27,.37],[.26,.5],[.13,.58],[0,.58]],gold,20,.96)
          a.sphere(k*.95,.39,.2,.16,'#348c65',14,8,.65,.35)
          a.box(k*.74,-.33,.34,.52,.17,.9,gold,.98)
          a.box(k*.74,-.33,.34,.36,.13,.72,'#772334',.55)
          for(let j=0;j<4;j++)a.sphere(k*(.88+j*.018),-.60+j*.21,.48,.055,j%2?'#e4ab58':'#61b88c',10,6,.83,.3)
        }
        for(const k of [-1,1])for(let i=0;i<5;i++){
          const y=-.64+i*.31
          a.extrude([k*(.64-.018*i),y,-.11],[[-.095,0],[0,.115],[.095,0],[0,-.115]],.042,gold,bronze,.93)
        }
        const shield:[number,number][]=[[-.35,.30],[.35,.30],[.32,-.17],[0,-.43],[-.32,-.17]]
        a.extrude([0,.32,-.14],shield,.09,pale,gold,.96)
        a.extrude([0,.30,-.075],shield.map(([x,y])=>[x*.72,y*.72]),.05,'#27634f',gold,.8)
        for(const [x,y] of [[0,.12],[0,-.10],[0,-.31],[-.18,-.07],[.18,-.07]])a.sphere(x,.34+y,-.018,.06,white,10,6,.5,.2)
      })
      m.part({spin:.29,bob:.15,pivot:[0,1.15,0]},a=>crown(a,[0,1.12,0],.71))
      m.part({spin:-.18},a=>{a.torus([0,.55,-.29],1.80,.048,gold,48,Math.PI/2,0,.23,.65);a.torus([0,.55,-.29],1.91,.022,s,48,Math.PI/2,0,.23,.8)})
      break
  }
  return {parts:m.parts,seed:Array.from(d.slug).reduce((a,c)=>Math.imul(a^c.charCodeAt(0),16777619)>>>0,2166136261)}
}
type RenderOptions={match?:boolean;portrait?:boolean;feedback?:'idle'|'locked'|'correct'|'wrong'|'timeout'|string;reduced?:boolean}
type Projected={points:[number,number][];depth:number;color:string;glow:number;metal:number;rgb:RGB}
function rgba(hex:string,alpha:number){const [r,g,b]=rgb(hex);return `rgba(${r},${g},${b},${alpha})`}
function noise(seed:number,i:number){let n=Math.imul(seed^(i*2654435761),2246822519);n^=n>>>13;return ((n>>>0)%100000)/100000}
function line(ctx:CanvasRenderingContext2D,x:number,y:number,x1:number,y1:number,color:string,width=1){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x1,y1);ctx.stroke()}
export function renderMeritArena(ctx:CanvasRenderingContext2D,w:number,h:number,scene:MeritScene,d:MeritArenaDesign,seconds:number,image?:CanvasImageSource|null,opts:RenderOptions={}){
  const t=opts.reduced?1.15:seconds
  const portrait=opts.portrait??h>w,match=!!opts.match
  const cx=w*.5,cy=h*(match&&portrait?.31:.48),radius=Math.min(w,h)
  const f=Math.min(w*1.02,h*1.48)*(portrait?1.12:1)
  const tilt=.17,cos=Math.cos(tilt),sin=Math.sin(tilt)
  const primary=d.primary,secondary=d.secondary,royal=d.slug==='trono'
  ctx.clearRect(0,0,w,h);ctx.fillStyle=d.ambient;ctx.fillRect(0,0,w,h)
  if(image){
    const im=image as HTMLImageElement,iw=im.naturalWidth||im.width,ih=im.naturalHeight||im.height
    if(iw&&ih){const scale=Math.max(w/iw,h/ih)*1.025,dw=iw*scale,dh=ih*scale;ctx.drawImage(image,(w-dw)*.5+Math.sin(t*.16)*(dw-w)*.17,(h-dh)*.48+Math.cos(t*.14)*(dh-h)*.12,dw,dh)}
  }
  const shade=ctx.createLinearGradient(0,0,0,h);shade.addColorStop(0,'rgba(3,9,16,.20)');shade.addColorStop(.38,'rgba(4,11,17,.32)');shade.addColorStop(.72,'rgba(4,10,15,.62)');shade.addColorStop(1,'rgba(2,7,12,.91)');ctx.fillStyle=shade;ctx.fillRect(0,0,w,h)
  const bgGlow=ctx.createRadialGradient(cx,cy,0,cx,cy,radius*.65);bgGlow.addColorStop(0,rgba(d.ambient,.91));bgGlow.addColorStop(.43,rgba(d.ambient,.67));bgGlow.addColorStop(.78,rgba(d.ambient,.12));bgGlow.addColorStop(1,rgba(d.ambient,0));ctx.fillStyle=bgGlow;ctx.fillRect(0,0,w,h)
  // Volumetric beams converge on the sculpture and shift slowly over time.
  ctx.save();ctx.globalCompositeOperation='screen'
  for(let k=0;k<4;k++){
    const start=w*(.12+k*.25),end=cx+Math.sin(t*.37+k*1.3)*radius*.26
    const g=ctx.createLinearGradient(start,0,end,cy+radius*.42);g.addColorStop(0,rgba(k%2?secondary:primary,.04));g.addColorStop(.48,rgba(k%2?secondary:primary,.15));g.addColorStop(1,rgba(primary,0))
    ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(start-2,0);ctx.lineTo(start+2,0);ctx.lineTo(end+radius*.17,cy+radius*.40);ctx.lineTo(end-radius*.16,cy+radius*.4);ctx.closePath();ctx.fill()
  }
  ctx.restore()
  // Floor halo and reflections, in the same perspective as the model.
  const floorY=cy+f*.24
  ctx.save();ctx.translate(cx,floorY);ctx.scale(1,.24)
  const halo=ctx.createRadialGradient(0,0,0,0,0,Math.min(w*.47,f*.44));halo.addColorStop(0,rgba(primary,.35));halo.addColorStop(.56,rgba(secondary,.25));halo.addColorStop(1,rgba(primary,0));ctx.fillStyle=halo;ctx.beginPath();ctx.arc(0,0,Math.min(w*.49,f*.5),0,TAU);ctx.fill()
  ctx.strokeStyle=rgba(primary,.54);ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,Math.min(w*.43,f*.38),0,TAU);ctx.stroke()
  ctx.strokeStyle=rgba(secondary,.23);ctx.beginPath();ctx.arc(0,0,Math.min(w*.47,f*.42),0,TAU);ctx.stroke();ctx.restore()
  const light=norm([-.75+Math.sin(t*.42)*.48,.93,1.05]),highlight=norm([light[0],light[1],light[2]+.8]),light2=norm([1,.3,.2])
  const projected:Projected[]=[]
  const camera=(v:V):V=>[v[0],v[1]*cos+v[2]*sin,v[2]*cos-v[1]*sin]
  const toScreen=(v:V):[number,number]=>{const scale=f/Math.max(3,7.3-v[2]);return [cx+v[0]*scale,cy-v[1]*scale]}
  for(const part of scene.parts){
    const m=part.motion,pivot=m.pivot||[0,0,0],phase=m.phase||0,angle=(m.spin||0)*t+(m.yaw||0)*Math.sin(t*.57+phase),roll=(m.rollSpin||0)*t+(m.roll||0)*Math.sin(t*.71+phase),bob=(m.bob||0)*Math.sin(t*1.25+phase)
    const ca=Math.cos(angle),sa=Math.sin(angle),cr=Math.cos(roll),sr=Math.sin(roll)
    const transform=(v:V):V=>{
      let x=v[0]-pivot[0],y=v[1]-pivot[1],z=v[2]-pivot[2]
      const x1=x*ca+z*sa,z1=z*ca-x*sa
      x=x1*cr-y*sr;y=x1*sr+y*cr;z=z1
      return camera([x+pivot[0],y+pivot[1]+bob,z+pivot[2]])
    }
    for(const face of part.faces){
      const ps=face.points.map(transform),n=norm(cross(sub(ps[1],ps[0]),sub(ps[2],ps[0])))
      const normal=n[2]<0?mul(n,-1):n
      const diffuse=Math.max(0,dot(normal,light)),rim=Math.max(0,dot(normal,light2))*.11
      const spec=Math.pow(Math.max(0,dot(normal,highlight)),20)*face.metal*.32
      const reflection=Math.pow(Math.abs(normal[0])*.72+Math.abs(normal[1])*.28,2)*face.metal*.13
      const bright=.24+.62*diffuse+rim+reflection+face.glow*.24
      const colors=face.color.map((c,i)=>Math.round(clamp(c*bright+spec*(i===2?232:255)+face.glow*24))) as RGB
      const depth=ps.reduce((a,v)=>a+v[2],0)/ps.length
      projected.push({points:ps.map(toScreen),depth,color:`rgb(${colors[0]},${colors[1]},${colors[2]})`,glow:face.glow,metal:face.metal,rgb:colors})
    }
  }
  projected.sort((a,b)=>a.depth-b.depth)
  ctx.lineJoin='round'
  for(const face of projected){
    const points=face.points
    ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.closePath()
    const minX=Math.min(...points.map(p=>p[0])),maxX=Math.max(...points.map(p=>p[0])),minY=Math.min(...points.map(p=>p[1])),maxY=Math.max(...points.map(p=>p[1]))
    // Large planes exhibit metal/environment reflections instead of flat
    // beige surfaces; small curved facets retain fast solid material shading.
    if(face.metal>.50&&maxX-minX>radius*.065&&maxY-minY>radius*.055){
      const reflect=ctx.createLinearGradient(minX,minY,maxX,maxY)
      const tone=(v:number,plus=0)=>'rgb('+face.rgb.map(c=>Math.round(clamp(c*v+plus))).join(',')+')'
      reflect.addColorStop(0,tone(1.34,6));reflect.addColorStop(.29,tone(1.02));reflect.addColorStop(.54,tone(.72));reflect.addColorStop(.82,tone(.92));reflect.addColorStop(1,tone(.64))
      ctx.fillStyle=reflect
    }else ctx.fillStyle=face.color
    ctx.fill()
    // Only the fine facets require seam treatment; large polygons retain
    // shaded edges and real depth.
    ctx.strokeStyle=face.color;ctx.lineWidth=.45;ctx.stroke()
  }
  // The atmosphere is theme-specific, not a generic particle overlay. Motion is
  // continuous and deterministic; no fast flashes or distracting front-of-HUD UI.
  ctx.save();ctx.globalCompositeOperation='screen'
  const energy=opts.feedback==='correct'?1.5:opts.feedback==='locked'?1.15:1
  const count=royal?56:40,areaH=match&&portrait?h*.66:h
  for(let i=0;i<count;i++){
    const a=noise(scene.seed,i*4),b=noise(scene.seed,i*4+1),c=noise(scene.seed,i*4+2),e=noise(scene.seed,i*4+3)
    const time=t*(.035+c*.045)
    let x:number,y:number,alpha=.25+.45*e
    if(d.motion==='orbit'){const ang=a*TAU+t*(.09+c*.17);x=cx+Math.cos(ang)*(radius*(.29+c*.22));y=cy+Math.sin(ang)*(radius*(.13+b*.21))}
    else if(d.motion==='rise'||d.motion==='sparks'){x=w*(.12+a*.76)+Math.sin(t*.7+i)*radius*.027;y=areaH*(.94-((b+time)%1)*.92)}
    else if(d.motion==='waves'){x=w*((a+time*.36)%1);y=cy+Math.sin(t*.56+x/w*TAU*1.7+i*.23)*radius*.16+(b-.5)*radius*.41}
    else if(d.motion==='scan'){x=w*((a+time*.5)%1);y=areaH*(.15+b*.62)}
    else {x=w*(.08+a*.84)+Math.sin(t*.88+i)*radius*.035;y=areaH*((b+time)%1)}
    const size=(.65+e*1.55)*Math.max(1,radius/300)
    ctx.globalAlpha=Math.min(.91,alpha*energy);ctx.fillStyle=i%3?primary:secondary
    if(d.motion==='confetti'){ctx.save();ctx.translate(x,y);ctx.rotate(t*.7+i);ctx.fillRect(-size,-size*.45,size*2.7,size*.8);ctx.restore()}
    else {ctx.beginPath();ctx.arc(x,y,size,0,TAU);ctx.fill();if(i%5===0){ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.65;ctx.beginPath();ctx.moveTo(x-size*2.3,y);ctx.lineTo(x+size*2.3,y);ctx.moveTo(x,y-size*2.3);ctx.lineTo(x,y+size*2.3);ctx.stroke()}}
  }
  ctx.globalAlpha=1
  // Lens blooms sit on the stage rig, not on the interface.
  for(let k=0;k<4;k++){
    const x=w*(.12+k*.253),y=cy+f*.255+Math.sin(t*.7+k)*radius*.018
    const glowRadius=radius*(.07+.013*Math.sin(t*.7+k))
    const bloom=ctx.createRadialGradient(x,y,0,x,y,glowRadius)
    bloom.addColorStop(0,rgba(k%2?secondary:primary,.7*energy));bloom.addColorStop(.16,rgba(k%2?secondary:primary,.32));bloom.addColorStop(1,rgba(primary,0))
    ctx.fillStyle=bloom;ctx.fillRect(x-glowRadius,y-glowRadius,glowRadius*2,glowRadius*2)
    line(ctx,x-glowRadius*.8,y,x+glowRadius*.8,y,rgba(primary,.35),.75)
  }
  if(d.motion==='waves'){
    for(let k=0;k<3;k++){ctx.beginPath();for(let x=0;x<=w;x+=Math.max(3,w/100)){const y=cy+radius*.24+k*radius*.055+Math.sin(x/w*TAU*2-t*.9+k)*radius*.036;if(x===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)}ctx.lineWidth=1.4;ctx.strokeStyle=rgba(k%2?secondary:primary,.44);ctx.stroke()}
  }else if(d.motion==='scan'){
    const y=cy+Math.sin(t*.7)*radius*.30,g=ctx.createLinearGradient(0,y-radius*.09,0,y+radius*.09);g.addColorStop(0,rgba(primary,0));g.addColorStop(.5,rgba(primary,.16));g.addColorStop(1,rgba(primary,0));ctx.fillStyle=g;ctx.fillRect(0,y-radius*.09,w,radius*.18);line(ctx,w*.11,y,w*.89,y,rgba(primary,.55),1)
  }
  ctx.restore()
  const vignette=ctx.createRadialGradient(cx,cy,radius*.16,cx,h*.49,Math.hypot(w,h)*.58);vignette.addColorStop(0,'rgba(0,0,0,0)');vignette.addColorStop(.73,'rgba(1,5,9,.14)');vignette.addColorStop(1,'rgba(1,5,9,.74)');ctx.fillStyle=vignette;ctx.fillRect(0,0,w,h)
  // Edge filigree: restrained brass in the gallery, never covering game controls.
  if(!match){ctx.strokeStyle=rgba(primary,.75);ctx.lineWidth=Math.max(1,radius*.005);ctx.strokeRect(w*.012,h*.023,w*.976,h*.954);ctx.strokeStyle=rgba(secondary,.35);ctx.lineWidth=1;ctx.strokeRect(w*.024,h*.041,w*.952,h*.918)}
}
