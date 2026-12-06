// Isolated preview-only Chromium test. No production accounts or Firestore writes.
if(process.env.VERCEL_ENV!=='preview')process.exit(0)
const {spawn,spawnSync}=require('node:child_process'),path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict')
const contacts=JSON.parse(fs.readFileSync('lib/call-contacts.json','utf8'))
assert.equal(contacts.length,15)
for(const c of contacts)for(const clip of ['hello','a','b','c','d']){
 const p=path.join('public/audio/luna',c.id==='AID_009'?'':c.id,clip+'.wav'), buf=fs.readFileSync(p)
 assert.equal(buf.toString('ascii',0,4),'RIFF');assert(buf.length>40000,p)
}
console.log('CONTACT_QA_AUDIO: 75 verified speech assets')
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'contact-qa-'))
const install=spawnSync('npm',['install','--prefix',tmp,'--no-save','--no-audit','--no-fund','puppeteer-core@23.11.1','@sparticuz/chromium@131.0.1'],{stdio:'inherit',timeout:120000})
if(install.status!==0)throw Error('Chromium install failed')
const puppeteer=require(path.join(tmp,'node_modules','puppeteer-core'));process.env.AWS_EXECUTION_ENV='AWS_Lambda_nodejs22.x';const chromium=require(path.join(tmp,'node_modules','@sparticuz/chromium'))
const port=3333, base='http://127.0.0.1:'+port
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p',String(port),'-H','127.0.0.1'],{stdio:['ignore','inherit','inherit'],env:process.env})
const delay=ms=>new Promise(r=>setTimeout(r,ms))
async function shot(page,key){const jpeg=Buffer.from(await page.screenshot({type:'jpeg',quality:42})).toString('base64');for(let i=0,j=0;i<jpeg.length;i+=1500,j++)console.log('CONTACT_QA_IMAGE '+key+' '+j+' '+jpeg.slice(i,i+1500))}
async function measure(page,selector){return page.evaluate(sel=>{const e=document.querySelector(sel),r=e.getBoundingClientRect();return {width:innerWidth,height:innerHeight,x:r.x,y:r.y,right:r.right,bottom:r.bottom,scroll:e.scrollHeight,client:e.clientHeight,overflow:e.scrollWidth-e.clientWidth}},selector)}
async function run(){let browser;try{
 for(let i=0;i<35;i++){try{if((await fetch(base+'/call-qa')).ok)break}catch{};await delay(400)}
 browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true})
 for(const [w,h,index] of [[390,844,1],[320,640,2],[844,390,1],[1366,768,0]]){
  const page=await browser.newPage();await page.setViewport({width:w,height:h,deviceScaleFactor:1})
  await page.evaluateOnNewDocument(()=>{window.__speech=[];const start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){window.__speech.push({duration:this.buffer?.duration,rate:this.playbackRate.value,running:this.context.state});return start.apply(this,args)}})
  await page.goto(base+'/call-qa',{waitUntil:'domcontentloaded',timeout:30000});await page.waitForSelector('[data-call-directory]')
  assert.equal(await page.$$eval('[data-call-directory] article',x=>x.length),15)
  if(w===390){await page.evaluate(()=>document.querySelector('[data-call-directory]').scrollIntoView());await page.waitForFunction(()=>[...document.querySelectorAll('[data-call-directory] article img')].slice(0,4).every(i=>i.complete&&i.naturalWidth>0));await shot(page,'store');await page.evaluate(()=>window.scrollTo(0,0))}
  await page.click('#open');await page.waitForSelector('[data-call-chooser]');let m=await measure(page,'[data-call-chooser]');assert(m.bottom<=h+2&&m.y>=0&&m.overflow<=1,JSON.stringify(m))
  const rows=await page.$$('[data-call-chooser] button[aria-pressed][style]');assert.equal(rows.length,3);await rows[index].click()
  if(w===390)await shot(page,'chooser')
  const cta=await page.evaluateHandle(()=>[...document.querySelectorAll('[data-call-chooser] button')].find(x=>x.textContent.trim().startsWith('Ligar a ')));await cta.asElement().click()
  await page.waitForSelector('[data-call-design="linha-nacional-v2"]',{timeout:15000})
  const modal=await measure(page,'[data-call-design]');assert(modal.bottom<=h+2&&modal.y>=0&&modal.overflow<=1,JSON.stringify(modal))
  const close=await page.$eval('button[aria-label="Desligar e voltar ao jogo"]',e=>Math.round(e.getBoundingClientRect().bottom))
  assert(close<=h+2,JSON.stringify({modal,close}))
  await page.waitForSelector('[data-call-state="speaking"]',{timeout:6000});await delay(160)
  const sounds=await page.evaluate(()=>window.__speech);assert(sounds.some(x=>x.duration>1&&x.running==='running'),JSON.stringify(sounds))
  if(w===390)await shot(page,'call')
  console.log('CONTACT_QA '+JSON.stringify({w,h,chooser:m,modal,close,sounds}))
  await page.click('button[aria-label="Desligar e voltar ao jogo"]');await page.waitForFunction(()=>!document.querySelector('[data-call-design]'));await page.close()
 }
 console.log('CONTACT_QA PASS: mobile, short phone, landscape, PC, portrait cards, selected audio and close')
 }finally{await browser?.close();server.kill();fs.rmSync(tmp,{recursive:true,force:true})}}
run().catch(e=>{console.error(e);process.exitCode=1})
