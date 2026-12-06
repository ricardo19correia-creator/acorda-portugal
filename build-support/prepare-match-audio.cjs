/* ACORDA PORTUGAL — PULSO DA NAÇÃO: original cinematic score and stingers.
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
      if(kind==='guitar'){
        // Double-course plucked strings, mellow wooden body, a gentle pick transient.
        const decay=Math.exp(-t*1.6), upper=Math.exp(-t*4.8), pick=Math.exp(-t*22);
        const course=(Math.sin(p)+.68*Math.sin(p*1.0018))/1.68
        return env*(decay*(.75*course+.16*Math.sin(2*p)*Math.exp(-t*1.2)) + upper*(.20*Math.sin(3*p)+.14*Math.sin(4*p)+.075*Math.sin(5.004*p)) + pick*(.055*Math.sin(7.03*p)+.037*Math.sin(9.12*p)))
      }
      if(kind==='warmPad'){
        const drift=.15*Math.sin(TAU*.23*t);
        return env*(.57*Math.sin(p+drift)+.22*Math.sin(p*.998)+.10*Math.sin(2*p+.31*Math.sin(TAU*.19*t))+.05*Math.sin(3*p))
      }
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
    for(const [ms,level] of [[37,.12],[81,.095],[149,.07],[241,.045],[373,.033],[547,.021]]){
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
    console.log(`Pulso da Nação: ${name} · ${seconds.toFixed(2)}s · ${buf.length} bytes`)
  }
  return {tone,thump,air,sweep,write}
}
// 24 bars at 80 BPM (72 seconds), a single evolving circular composition.
// Original melody and harmony, influenced by the warmth of double-course
// Portuguese strings, with restrained cinematic pads and space for thinking.
const beat=60/80, barLen=4*beat, bed=session(24*barLen,true)
const chords=[
  [38,45,50,53,57,64],[34,41,46,50,53,60], // Dm(add9), Bbmaj(add9)
  [41,48,53,57,60,67],[36,43,48,52,55,62], // F(add9), C(add9)
  [38,45,50,53,57,64],[43,50,55,58,62,69], // Dm, Gm(add9)
  [34,41,46,50,53,57],[33,40,45,52,55,62], // Bbmaj7, Asus
  [38,45,50,53,57,64],[41,48,53,57,60,67],
  [36,43,48,52,55,64],[34,41,46,50,53,60],
  [43,50,55,58,62,69],[38,45,50,53,57,64],
  [34,41,46,50,53,60],[33,40,45,52,57,64],
  [38,45,50,53,57,64],[34,41,46,50,53,60],
  [41,48,53,57,60,67],[36,43,48,52,55,62],
  [43,50,55,58,62,69],[34,41,46,50,53,57],
  [33,40,45,52,55,62],[38,45,50,53,57,64]
]
// A signature four-note motif, varied in rhythm / octave every phrase;
// silence between phrases is part of the arrangement, not a ticking loop.
const motifs=[
  [[.32,69],[1.73,65],[3.16,64]],[[.76,62],[2.5,65]],[[1.18,67],[3.08,69]],[],
  [[.26,69],[2.08,72]],[[1.05,70],[2.72,65]],[],[[.58,64],[2.92,62]],
  [[.38,65],[1.85,69]],[[.9,72],[2.43,69]],[[1.08,67]],[],
  [[.45,70],[2.31,69]],[[.84,65],[2.9,64]],[[.23,65],[2.52,62]],[],
  [[.29,69],[1.92,65],[3.18,64]],[[1.14,62]],[[.56,67],[2.26,69]],[],
  [[.25,70],[2.64,67]],[[.7,65],[2.55,62]],[[1.3,64]],[[.65,62]]
]
for(let bar=0;bar<chords.length;bar++){
  const chord=chords[bar], start=bar*barLen
  bed.tone(start-.6,barLen+1.35,chord[0],.073,0,'bass',.92,1.25)
  for(let i=1;i<chord.length;i++){
    const pan=[0,-.55,.42,-.33,.55,-.15][i]
    bed.tone(start-.48,barLen+1.13,chord[i],i===1?.037:.022,pan,'warmPad',.91,1.14)
  }
  // Restrained plucks and warm pulse, never a relentless percussive beat.
  if(bar%4!==3){bed.tone(start+.07,1.85,chord[1]+12,.028,-.49,'guitar',.009,1.05)}
  if(bar%3===0)bed.thump(start+.12,.034,.43)
  if(bar%4===2)bed.tone(start+2.22,1.5,chord[3]+12,.022,.53,'guitar',.009,.8)
  for(const [offset,n] of motifs[bar]){
    bed.tone(start+offset*beat,2.25,n,.041,offset<1?-.22:.27,'guitar',.009,1.2)
    bed.tone(start+offset*beat+.34,1.5,n,.009,offset<1?.5:-.5,'guitar',.007,.9)
  }
}
bed.write('pulso-nacao-v2',.52)
// 1.65-second seal: low strike, two increasingly close heartbeats, rising
// metallic strings and a deliberate breath of silence before the verdict.
const lock=session(1.70)
lock.thump(0,.35,.40);lock.tone(0,.34,50,.12,0,'bass',.006,.25)
lock.tone(.035,.72,74,.11,-.28,'guitar',.006,.59);lock.tone(.075,.6,69,.055,.35,'glass',.009,.48)
lock.thump(.49,.16,.32);lock.thump(.94,.21,.27);lock.thump(1.28,.25,.24)
lock.sweep(.24,1.24,95,395,.15);lock.sweep(.67,.81,174,496,.08,.42)
lock.air(.25,1.32,.19,0,true);lock.write('selo-v2',.74)
// The signature motif resolves upwards in a full but measured major chord,
// like a golden light opening across the studio.
const good=session(2.12)
good.thump(0,.28,.45);good.air(0,.72,.10,0,false)
;[38,50,57,62,66,69,76].forEach((n,i)=>good.tone(.015+i*.024,1.82-i*.04,n,i<2?.11:.078,i%2?-.46:.46,i<2?'bass':'warmPad',.035,1.0))
;[[.02,62],[.15,66],[.29,69],[.45,76],[.69,78]].forEach(([t,n],i)=>{good.tone(t,1.3,n,.104,i%2?.38:-.38,'guitar',.007,.81);good.tone(t+.025,1.15,n+12,.026,i%2?-.35:.35,'glass',.008,.75)})
good.sweep(.08,.38,153,490,.075);good.write('vitoria-v2',.80)
// A low bronze impact and a falling resolution; suspense, not punishment.
const bad=session(1.96)
bad.thump(0,.31,.59);bad.air(0,.61,.09,0,false)
;[38,45,50,53].forEach((n,i)=>bad.tone(.02+i*.026,1.66-i*.09,n,.11,i%2?.34:-.34,i<2?'bass':'warmPad',.04,.98))
;[[.06,65],[.27,62],[.52,57]].forEach(([t,n],i)=>bad.tone(t,1.27,n,.098,i%2?.26:-.26,'guitar',.007,.9))
bad.sweep(.04,.77,224,69,.13);bad.write('queda-v2',.76)
const timeout=session(1.30)
timeout.thump(0,.25,.36);timeout.tone(.02,.84,45,.15,0,'bass',.005,.63)
timeout.tone(.10,.82,57,.10,.26,'guitar',.009,.61);timeout.tone(.27,.75,50,.095,-.26,'glass',.009,.63)
timeout.write('tempo-v2',.68)
