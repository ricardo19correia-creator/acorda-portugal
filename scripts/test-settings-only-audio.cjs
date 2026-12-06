// The app-wide soundtrack is independent of its controls. No page except
// Definições may render a global music/volume control.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..')
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
function walk(dir){
  return fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(entry=>{
    const rel=path.join(dir,entry.name)
    return entry.isDirectory()?walk(rel):[rel]
  })
}
for(const file of ['app','components','context'].flatMap(walk).filter(f=>/\.(tsx?|css)$/.test(f))){
  const content=read(file)
  assert.doesNotMatch(content,/\bMusicControl\b|data-global-music-control|data-match-music-inline/,file)
  if(file!=='app/definicoes/page.tsx'&&file!=='context/AudioContext.tsx'){
    assert.doesNotMatch(content,/\btoggleMute\b|\btogglePlay\b|\bsetVolume\b|\bpauseBgm\b|\bplayBgm\b/,file)
  }
}
const provider=read('context/AudioContext.tsx')
assert.match(provider,/<audio[^>]*data-ap-soundtrack=/)
assert.match(provider,/window\.addEventListener\('pointerdown',gesture/)
assert.match(provider,/savePref\('bgm_muted'/)
assert.match(provider,/savePref\('bgm_volume'/)
assert.match(provider,/savePref\('bgm_enabled'/)
const settings=read('app/definicoes/page.tsx')
for(const control of ['Música de fundo','Volume da música','Silenciar música','Efeitos sonoros','Locuções em português'])assert.ok(settings.includes(control),control)
assert.match(settings,/onClick=\{toggleMute\}/)
assert.match(settings,/onChange=\{toggleMusic\}/)
assert.match(settings,/setVolume\(Number\(e.target.value\)\)/)
assert.match(read('components/site-header.tsx'),/label: 'Definições'[^\n]*href: '\/definicoes'/)
console.log('PASS: no global, inline or post-match audio buttons; central settings, persistence, soundtrack and automatic playback preserved.')
