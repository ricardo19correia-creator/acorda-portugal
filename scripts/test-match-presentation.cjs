const assert = require('node:assert/strict')
const fs = require('node:fs');const path=require('node:path');const ts=require('typescript');const crypto=require('node:crypto')
const p=path.join(__dirname,'../lib/match-presentation.ts');const m={exports:{}};new Function('exports','module',ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(m.exports,m)
const {MATCH_LOCK_MS,MATCH_CORRECT_HOLD_MS,MATCH_WRONG_HOLD_MS,DUEL_REVEAL_HOLD_MS,MATCH_BED,MATCH_CUES,matchMusicScale}=m.exports
assert(MATCH_LOCK_MS>=1500&&MATCH_LOCK_MS<=1800);assert(DUEL_REVEAL_HOLD_MS+MATCH_LOCK_MS<15000);assert(MATCH_CORRECT_HOLD_MS>=1900&&MATCH_WRONG_HOLD_MS>=1900)
assert.equal(matchMusicScale('quiet'),0);assert(matchMusicScale('locking')<matchMusicScale('revealed'));assert(matchMusicScale('revealed')<matchMusicScale('thinking'));assert(matchMusicScale('urgent')>matchMusicScale('thinking'));assert(matchMusicScale(null)<=1)
const all=[MATCH_BED,...Object.values(MATCH_CUES)],digests=new Set()
for(const src of all){
  const file=fs.readFileSync(path.join(__dirname,'../public',src));assert.equal(file.toString('ascii',0,4),'RIFF');assert.equal(file.toString('ascii',8,12),'WAVE');assert.equal(file.readUInt16LE(22),2);assert.equal(file.readUInt16LE(34),16);assert.equal(file.readUInt32LE(40),file.length-44)
  let peak=0,sum=0,stereo=0
  for(let i=44;i<file.length;i+=4){const l=file.readInt16LE(i),r=file.readInt16LE(i+2);peak=Math.max(peak,Math.abs(l),Math.abs(r));sum+=l*l+r*r;stereo+=Math.abs(l-r)}
  const rms=Math.sqrt(sum/((file.length-44)/2))/32768;assert(peak>10000&&peak<32000);assert(rms>.025&&rms<.6);assert(stereo>10000)
  digests.add(crypto.createHash('sha256').update(file).digest('hex'))
  const duration=(file.length-44)/file.readUInt32LE(28);console.log(src,`${duration.toFixed(2)}s`, `peak ${(peak/32768).toFixed(2)}`,`rms ${rms.toFixed(3)}`)
  if(src===MATCH_CUES.lock)assert(duration>MATCH_LOCK_MS/1000 && duration-MATCH_LOCK_MS/1000<.12)
  if(src===MATCH_CUES.correct)assert(Math.abs(duration-MATCH_CORRECT_HOLD_MS/1000)<.1)
  if(src===MATCH_CUES.wrong)assert(Math.abs(duration-MATCH_WRONG_HOLD_MS/1000)<.2)
  if(src===MATCH_BED){
    assert(duration>=60)
    assert(rms<.23,'Ambient level too prominent')
    // A circular score with no hard waveform cut at its wrapping point.
    for(const channel of [0,2])assert(Math.abs(file.readInt16LE(44+channel)-file.readInt16LE(file.length-4+channel))<400)
    const seconds=Array.from({length:Math.floor(duration)},(_,i)=>{
      const start=44+i*file.readUInt32LE(28),end=start+file.readUInt32LE(28)
      return crypto.createHash('sha256').update(file.subarray(start,end)).digest('hex')
    })
    assert.equal(new Set(seconds).size,seconds.length,'Repeated identical music sections')
  }
}
assert.equal(digests.size,5)
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8')
const provider=read('context/AudioContext.tsx')
assert.match(provider,/BGM_PLAYLIST: readonly string\[\] = \[MATCH_BED\]/)
assert(!/musica-0[1-4]|tensao-v1/.test(provider))
assert.match(provider,/audio\.loop = true/)
const stageMix=provider.slice(provider.indexOf('const setMatchStage ='),provider.indexOf('const startAudio ='))
assert(!/\.src\s*=|\.load\(|currentTime\s*=/.test(stageMix),'Stage changes must not restart music')
assert.match(provider,/stageRef\.current === 'quiet'/)
assert.match(provider,/visibilitychange/)
for(const component of ['components/quiz/quiz-screen.tsx','components/duel-arena.tsx','components/quiz/arena-game-preview.tsx']){
  assert.match(read(component),/<RoundSpectacle state=/)
  assert.match(read(component),/pulso-da-nacao-v2/)
}
const css=read('components/quiz/match-arena.module.css')
assert.match(css,/prefers-reduced-motion:reduce.*roundSpectacle/)
assert.match(css,/data-ap-reduced-motion.*roundSpectacle/)
assert.match(css,/pointer-events:none;isolation:isolate;contain:strict/)
console.log('PASS: 72s continuous score, loop seam, original distinct cues, ducking, timing, shared stage effects and reduced motion.')
