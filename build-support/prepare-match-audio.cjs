/* ACORDA PORTUGAL — PALCO NEON: original cinematic score and stingers.
 * Deterministic additive synthesis, no samples/recordings from any TV programme.
 * Generates portable stereo PCM WAVs, free of runtime downloads or API calls. */
const fs = require('node:fs')
const path = require('node:path')
const RATE = 24000, TAU = 2 * Math.PI
const out = path.join(__dirname, '../public/audio/match')
fs.mkdirSync(out, { recursive: true })
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const hz = n => 440 * 2 ** ((n - 69) / 12)
const shape = (t,d,a,r) => Math.min(1,t/a) * Math.min(1,(d-t)/r)
let seed=17843
const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return ((seed>>>0)/4294967296)*2-1}
function session(seconds, loop=false) {
  const size=Math.round(RATE*seconds), L=new Float64Array(size), R=new Float64Array(size)
  function add(start, duration, volume, pan, wave) {
    const offset=Math.round(start*RATE), count=Math.round(duration*RATE), l=Math.sqrt((1-pan)/2), r=Math.sqrt((1+pan)/2)
    for(let i=0;i<count;i++) {
      let j=offset+i; if(loop)j=((j%size)+size)%size; if(j<0||j>=size)continue
      const t=i/RATE, v=wave(t,duration)*volume; L[j]+=v*l; R[j]+=v*r
    }
  }
  function tone(start,d,n,vol,pan=0,kind='strings',attack=.12,release=.45){
    const f=hz(n)
    add(start,d,vol,pan,(t,duration)=>{
      const p=TAU*f*t, vibrato=.38*Math.sin(TAU*4.4*t), env=shape(t,duration,attack,Math.min(release,duration*.72))
      if(kind==='glass')return env*Math.exp(-t*3.2)*(Math.sin(p)+.34*Math.sin(2.005*p)+.14*Math.sin(3.017*p))
      if(kind==='bass')return env*(Math.sin(p)+.16*Math.sin(2*p)+.07*Math.sin(3*p))
      if(kind==='brass')return env*(Math.sin(p+vibrato)+.31*Math.sin(2*p)+.15*Math.sin(3*p)+.07*Math.sin(4*p))
      return env*(.55*Math.sin(p+vibrato)+.25*Math.sin(p*1.003)-.10*Math.sin(2*p)+.09*Math.sin(3*p)+.035*Math.sin(4*p))
    })
  }
  function thump(start,vol=.16,d=.34,pan=0){
    let last=0
    add(start,d,vol,pan,(t)=>{last=.86*last+.14*noise();return (Math.sin(TAU*(49*t+5*(1-Math.exp(-t*14))))*.83+last*.22)*Math.exp(-t*13)*Math.min(t/.006,1)})
  }
  function air(start,d,vol=.06,pan=0,rise=true){
    let slow=0,fast=0
    add(start,d,vol,pan,t=>{const n=noise();slow=.988*slow+.012*n;fast=.7*fast+.3*n;const env=shape(t,d,rise?d*.72:.008,Math.min(d*.55,.36));return (fast-slow)*env})
  }
  function sweep(start,d,from,to,vol,pan=0){
    add(start,d,vol,pan,t=>{const a=(to-from)/d;return shape(t,d,d*.48,.18)*(Math.sin(TAU*(from*t+.5*a*t*t))+.22*Math.sin(TAU*(2*from*t+a*t*t)))})
  }
  function write(name, ceiling=.78){
    // Small stereo room; circular taps make the music loop seamless.
    const dryL=L.slice(),dryR=R.slice()
    for(const [ms,level] of [[37,.15],[81,.10],[149,.075],[241,.044]]){
      const offset=Math.round(ms*RATE/1000)
      for(let i=0;i<size;i++){let j=i-offset;if(j<0){if(!loop)continue;j+=size}L[i]+=dryR[j]*level;R[i]+=dryL[j]*level}
    }
    let peak=0;for(let i=0;i<size;i++)peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]))
    const gain=ceiling/Math.max(peak,.001), buf=Buffer.alloc(44+size*4)
    buf.write('RIFF',0);buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8);buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(2,22);buf.writeUInt32LE(RATE,24);buf.writeUInt32LE(RATE*4,28);buf.writeUInt16LE(4,32);buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(size*4,40)
    for(let i=0;i<size;i++){
      const fade=loop?1:Math.min(1,i/(RATE*.003),(size-1-i)/(RATE*.085))
      buf.writeInt16LE(Math.round(clamp(L[i]*gain*fade,-1,1)*32767),44+i*4);buf.writeInt16LE(Math.round(clamp(R[i]*gain*fade,-1,1)*32767),46+i*4)
    }
    fs.writeFileSync(path.join(out,name+'.wav'),buf)
    console.log(`Palco Neon: ${name} · ${seconds.toFixed(2)}s · ${buf.length} bytes`)
  }
  return {tone,thump,air,sweep,write}
}
// 32 beats, an original minor-mode cue with soft strings, heartbeat and sparse glass arpeggios.
const beat=60/80, bed=session(32*beat,true)
const chords=[[38,45,50,53,57],[34,41,46,50,53],[43,50,55,58,62],[33,40,45,52,55]]
for(let bar=0;bar<8;bar++){
  const root=chords[Math.floor(bar/2)], start=bar*4*beat
  for(let i=0;i<root.length;i++)bed.tone(start-.24,4*beat+.56,root[i],i===0?.12:.045,i%2?-.58:.58,i===0?'bass':'strings',.47,.65)
  bed.thump(start,.19,.43);bed.thump(start+beat*1.5,.105,.29);bed.thump(start+beat*2.85,.08,.28)
  for(let i=0;i<4;i++){const n=root[2+(i+bar)%3]+12;bed.tone(start+(i+.32)*beat,.63,n,.034+(i===0?.012:0),i%2?.62:-.62,'glass',.009,.35)}
  if(bar%2===1)bed.air(start+beat*2,beat*1.95,.07,0,true)
}
bed.write('tensao-v1',.58)
// Lock arrives on the click; upward tension ends just before revelation at 1.3s.
const lock=session(1.48);lock.thump(0,.27,.39);lock.tone(0,.5,45,.21,0,'bass',.007,.39);lock.tone(.03,.6,77,.12,-.35,'glass',.009,.42);lock.tone(.07,.52,82,.07,.45,'glass',.009,.4);lock.sweep(.25,1.05,112,330,.18);lock.air(.25,1.09,.12,0,true);lock.thump(.74,.08,.23);lock.write('bloqueio-v1',.72)
// A spacious, resolute D major add9 resolution; not any existing show theme.
const good=session(1.85);good.thump(0,.25,.5);good.air(0,.6,.07,0,false);[38,50,57,62,66,69,76].forEach((n,i)=>good.tone(i*.027,1.6-i*.04,n,i<2?.11:.087,i%2?-.52:.52,i<3?'brass':'strings',.045,.72));[74,78,81,88].forEach((n,i)=>good.tone(.05+i*.13,.95,n,.092,i%2?.58:-.58,'glass',.008,.55));good.write('acerto-v1',.8)
// Falling minor brass and low resonant impact; clearly distinct, never a harsh alarm.
const bad=session(1.68);bad.thump(0,.32,.6);bad.air(0,.48,.075,0,false);[33,40,46,51].forEach((n,i)=>bad.tone(.015+i*.024,1.34-i*.07,n,.12,i%2?.32:-.32,i<2?'bass':'brass',.027,.7));bad.sweep(.05,.81,230,62,.13);bad.write('erro-v1',.76)
const timeout=session(.83);timeout.thump(0,.25,.45);timeout.tone(.04,.63,40,.17,0,'bass',.005,.5);timeout.tone(.09,.47,46,.08,.3,'brass',.015,.35);timeout.write('tempo-v1',.65)
