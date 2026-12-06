// Isolated preview-only Chromium test. No player accounts or real game writes.
if(process.env.VERCEL_ENV!=='preview')process.exit(0)
const {spawn,spawnSync}=require('node:child_process'),path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict')
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'match-qa-'))
const install=spawnSync('npm',['install','--prefix',tmp,'--no-save','--no-audit','--no-fund','puppeteer-core@23.11.1','@sparticuz/chromium@131.0.1'],{stdio:'inherit',timeout:120000})
if(install.status!==0)throw Error('QA Chromium install failed')
const puppeteer=require(path.join(tmp,'node_modules','puppeteer-core'));process.env.AWS_EXECUTION_ENV='AWS_Lambda_nodejs22.x';const chromium=require(path.join(tmp,'node_modules','@sparticuz/chromium'))
const port=3333, base='http://127.0.0.1:'+port
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p',String(port),'-H','127.0.0.1'],{stdio:['ignore','inherit','inherit'],env:process.env})
const delay=ms=>new Promise(r=>setTimeout(r,ms))
async function metrics(page){return await page.evaluate(()=>{const shell=document.querySelector('[data-round-state]');const options=Array.from(document.querySelectorAll('button[aria-label^="Opção "]'));return {state:shell?.dataset.roundState,width:innerWidth,height:innerHeight,scroll:shell?.scrollHeight,footer:Math.round(shell?.querySelector('footer')?.getBoundingClientRect().bottom||0),choices:options.length,disabled:options.filter(x=>x.disabled).length,svg:options.every(x=>x.querySelector('svg path[vector-effect]')),score:document.querySelector('audio[src*="tensao-v1"]')?.src||null}})}
async function shot(page,key){const jpeg=Buffer.from(await page.screenshot({type:'jpeg',quality:57})).toString('base64');for(let i=0,j=0;i<jpeg.length;i+=1500,j++)console.log('MATCH_QA_IMAGE '+key+' '+j+' '+jpeg.slice(i,i+1500))}
async function run(){let browser;try{
 for(let i=0;i<35;i++){try{if((await fetch(base+'/arena-stage-qa')).ok)break}catch{};await delay(400)}
 browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true})
 for(const [arena,width,height] of [['Coliseu',390,844],['Fortaleza',320,640],['Terreiro',360,740],['Coliseu',844,390],['Coliseu',1366,768]]){
  const page=await browser.newPage();await page.setViewport({width,height,deviceScaleFactor:1})
  await page.evaluateOnNewDocument(()=>{localStorage.setItem('bgm_enabled','true');localStorage.setItem('bgm_muted','false');localStorage.setItem('ap_sfx_enabled','true');window.__cues=[];const start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){window.__cues.push({duration:this.buffer?.duration,state:this.context.state});return start.apply(this,args)};const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(...args){if(this.src.includes('/audio/match/'))window.__cues.push({media:this.src});return play.apply(this,args)}})
  await page.goto(base+'/arena-stage-qa?arena='+arena,{waitUntil:'domcontentloaded',timeout:30000})
  await page.waitForSelector('button[aria-label^="Opção C:"]',{timeout:15000});await page.waitForFunction(()=>document.querySelector('audio[src*="tensao-v1"]')?.readyState>=2,{timeout:20000});await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images).filter(i=>i.src.includes('/arena-stage/')).map(i=>i.decode()))});await delay(400)
  const idle=await metrics(page);assert.equal(idle.choices,4);assert(idle.svg&&idle.score);assert(idle.footer<=height+6,JSON.stringify(idle));
  let t=Date.now();await page.click('button[aria-label^="Opção C:"]');await page.waitForSelector('[data-round-state="locked"]');const locked=await metrics(page);assert.equal(locked.disabled,4);assert(locked.footer<=height+8,JSON.stringify(locked));assert.equal(await page.$$('button[data-state="correct"]').then(x=>x.length),0)
  if(width===390)await shot(page,'locked')
  await page.waitForSelector('[data-round-state="correct"]',{timeout:4000});const elapsed=Date.now()-t;assert(elapsed>=1150&&elapsed<3500,`lock ${elapsed}`);const correct=await metrics(page);assert(correct.footer<=height+8,JSON.stringify(correct));await delay(220)
  const sounds=await page.evaluate(()=>window.__cues);assert(sounds.some(x=>x.duration&&Math.abs(x.duration-1.48)<.05||x.media?.includes('bloqueio-v1')),JSON.stringify(sounds));assert(sounds.some(x=>x.duration&&Math.abs(x.duration-1.85)<.05||x.media?.includes('acerto-v1')),JSON.stringify(sounds));
  console.log('MATCH_QA '+arena+' '+width+' '+JSON.stringify({idle,locked,correct,elapsed,sounds:sounds.filter(x=>x.duration||x.media?.includes('acerto')||x.media?.includes('bloqueio'))}))
  if(width===390){
    await shot(page,'correct');await page.click('button[aria-label="Controlar som da partida"]');await page.waitForSelector('button[aria-pressed="false"]');await page.evaluate(()=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Silenciar').click());await page.waitForFunction(()=>document.querySelector('audio[src*="tensao-v1"]')?.muted===true);await page.click('button[aria-label="Fechar controlos"]');await page.evaluate(()=>Array.from(document.querySelectorAll('footer button')).find(b=>b.textContent.includes('Passar pergunta')).click());await page.waitForSelector('[data-round-state="idle"]');const before=await page.evaluate(()=>window.__cues.length);await page.click('button[aria-label^="Opção A:"]');await page.waitForSelector('[data-round-state="wrong"]');await delay(300);assert.equal(await page.evaluate(()=>window.__cues.length),before,'Mute must stop match effects');assert.equal(await page.$$('button[data-state="wrong"]').then(x=>x.length),1);await shot(page,'wrong');await page.evaluate(()=>Array.from(document.querySelectorAll('footer button')).find(b=>b.textContent.includes('Desistir')).click());await page.waitForFunction(()=>Array.from(document.querySelectorAll('audio')).some(a=>a.src.includes('/audio/musica-'))&&!document.querySelector('audio[src*="tensao-v1"]'));console.log('MATCH_QA_MUTE_AND_RESTORE PASS')
  }
  await page.close()
 }
}finally{if(browser)await browser.close();server.kill('SIGTERM');fs.rmSync(tmp,{recursive:true,force:true})}}
run().catch(e=>{console.error(e);process.exitCode=1})
