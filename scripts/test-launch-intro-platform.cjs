const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const page = fs.readFileSync('app/layout.tsx','utf8')
const head = page.slice(page.indexOf('// Android already played'),page.indexOf('// Auto-recuperação'))
const bodyStart = page.indexOf('(function() {\n  var root = document.documentElement;\n  if (!root.classList')
const bodyEnd = page.indexOf('` }} />',bodyStart)
assert.ok(bodyStart > 0 && bodyEnd > bodyStart)
const body = page.slice(bodyStart,bodyEnd)
function run({ua='',bridge,cap,lateBridge,search='',path='/',wide=false}={}) {
  const active=new Set(); const loads=[]; let playing=0
  const root={classList:{add:x=>active.add(x),remove:x=>active.delete(x),contains:x=>active.has(x)},dataset:{}}
  const vid={addEventListener(){}, setAttribute(){}, removeAttribute(){}, pause(){}, play(){playing++;return Promise.resolve()}}
  Object.defineProperty(vid,'src',{set(value){loads.push(value)},get(){return loads.at(-1)}})
  const window={Capacitor:cap,androidBridge:bridge,matchMedia:()=>({matches:wide})}
  const document={documentElement:root,getElementById:()=>vid,addEventListener(){},removeEventListener(){}}
  const sandbox={navigator:{userAgent:ua},location:{pathname:path,search,hash:''},window,document,setTimeout:()=>0,clearTimeout(){}}
  vm.runInNewContext(head,sandbox)
  if(lateBridge)window.androidBridge={postMessage(){}}
  vm.runInNewContext(body,sandbox)
  return [playing,loads,active.has('ap-launch-intro')]
}
for (const options of [
  {ua:'Android Chrome InviktusNativeIntro/1'},
  {ua:'Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 Version/4.0 Chrome/133.0.0.0 Mobile Safari/537.36'},
  {bridge:{postMessage(){}},ua:'Custom release without marker'},
  {cap:{getPlatform:()=> 'android',isNativePlatform:()=>true}},
  {lateBridge:true},
  {search:'?ap_build=0123456789ab'},
  {path:'/entrar'},
]) assert.deepEqual(run(options),[0,[],false])
assert.deepEqual(run({ua:'Chrome Desktop',wide:true}),[1,['/videos/inviktus-flow-v8.mp4'],true])
assert.deepEqual(run({ua:'Mozilla/5.0 (Linux; Android 15; Pixel 8) Chrome/133.0.0.0 Mobile Safari/537.36'}),[1,['/videos/inviktus-flow-v8.mp4'],true])
assert.deepEqual(run({cap:{getPlatform:()=> 'web',isNativePlatform:()=>false}}),[1,['/videos/inviktus-flow-v8.mp4'],true])
console.log('Passou: abertura nativa não repetida; Chrome mantém uma abertura; atualizações e login não repetem.')

const native=fs.readFileSync('android/app/src/main/java/pt/acordaportugal/app/MainActivity.java','utf8')
assert.ok(native.includes('BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE'))
assert.ok(native.includes('setDecorFitsSystemWindows(getWindow(), false)'))
assert.ok(native.includes('onWindowFocusChanged'))
assert.ok(native.includes('Math.min((double) w/videoWidth, (double) h/videoHeight)'))
assert.ok(native.includes('prepareBackdrop'))
assert.ok(!native.includes('.show(restoreBars)'))
assert.ok(page.includes('inviktus-opening-backdrop.webp'))
console.log('Passou: preservação do vídeo, preenchimento visual e imersão persistente no código nativo.')
