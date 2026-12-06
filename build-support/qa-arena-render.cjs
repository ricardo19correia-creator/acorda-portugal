// Temporary isolated verification: render dummy scenes only, never touch a real game account.
if(process.env.VERCEL_ENV!=='preview')process.exit(0)
const {spawn,spawnSync}=require('node:child_process')
const path=require('node:path')
const fs=require('node:fs')
const os=require('node:os')
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'arena-render-'))
const install=spawnSync('npm',['install','--prefix',tmp,'--no-save','--no-audit','--no-fund','puppeteer-core@23.11.1','@sparticuz/chromium@131.0.1'],{stdio:'inherit',timeout:120000})
if(install.status!==0)throw new Error('QA Chromium install failed')
const puppeteer=require(path.join(tmp,'node_modules','puppeteer-core'))
process.env.AWS_EXECUTION_ENV="AWS_Lambda_nodejs22.x" // match the AL2023 bundled system libraries in this test process
const chromium=require(path.join(tmp,'node_modules','@sparticuz/chromium'))
const port=3333
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p',String(port),'-H','127.0.0.1'],{stdio:['ignore','inherit','inherit'],env:process.env})
const delay=ms=>new Promise(r=>setTimeout(r,ms))
async function run(){
 let browser
 try{
  for(let i=0;i<30;i++){try{const r=await fetch('http://127.0.0.1:'+port+'/arena-stage-qa?frame=1');if(r.ok)break}catch{};await delay(400)}
  browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true})
  for(const [arena,width,height] of [['Coliseu',390,844],['Terreiro',360,740],['Fortaleza',320,640],['Evento',412,915],['Coliseu',844,390],['Terreiro',1000,562],['Coliseu',1366,768],['Terreiro',1920,1080]]){
   const page=await browser.newPage();await page.setViewport({width,height,deviceScaleFactor:1})
   await page.goto('http://127.0.0.1:'+port+'/arena-stage-qa?frame=1&arena='+arena,{waitUntil:'domcontentloaded',timeout:30000})
   await page.waitForSelector('img[src*="/arena-stage/"]',{timeout:15000})
   await page.evaluate(async()=>{await Promise.all(Array.from(document.images).filter(i=>i.src.includes('/arena-stage/')).map(i=>i.decode()));await document.fonts.ready})
   const metrics=await page.evaluate(()=>{
    const art=document.querySelector('img[src*="/arena-stage/"]')
    const shell=document.querySelector('[class*="__shell"]')||document.querySelector('[class*="shell"]')
    const answers=Array.from(document.querySelectorAll('button[aria-label^="Opção "]'))
    const rect=art.getBoundingClientRect()
    return {imageLoaded:art.naturalWidth>0,objectFit:getComputedStyle(art).objectFit,artWidth:Math.round(rect.width),artHeight:Math.round(rect.height),imageRatio:art.naturalWidth/art.naturalHeight,viewport:[innerWidth,innerHeight],shellScrollHeight:shell?.scrollHeight,shellHeight:shell?.clientHeight,imageCount:document.querySelectorAll('img[src*="/arena-stage/"]').length,answerCount:answers.length,lastAnswerBottom:Math.round(answers.at(-1)?.getBoundingClientRect().bottom||0),footerBottom:Math.round(document.querySelector('footer')?.getBoundingClientRect().bottom||0)}
   })
   console.log('ARENA_QA_METRICS '+arena+' '+width+' '+JSON.stringify(metrics))
   if(!metrics.imageLoaded||metrics.objectFit!=='cover'||metrics.answerCount!==4||metrics.imageCount!==1||metrics.artWidth<width-1||metrics.artHeight<height-1||metrics.footerBottom>height+5||metrics.shellScrollHeight>height+5)throw new Error('Arena layout failed: '+arena)
   if(arena==='Coliseu'&&(width===390||width===1366)){
   
   const shot=await page.screenshot({type:'jpeg',quality:68}); const jpeg=Buffer.from(width===1366?await require('sharp')(Buffer.from(shot)).resize({width:900}).jpeg({quality:55}).toBuffer():shot).toString('base64')
   const key=arena+'-'+width
   for(let i=0,j=0;i<jpeg.length;i+=1500,j++)console.log('ARENA_QA_IMAGE '+key+' '+j+' '+jpeg.slice(i,i+1500))
   }
   await page.click('button[aria-label^="Opção C:"]');await page.waitForSelector('button[aria-label*="Resposta correta"]',{timeout:3000});console.log('ARENA_QA_INTERACTION '+arena+' '+width+' PASS');await page.close()
  }
 }finally{if(browser)await browser.close();server.kill('SIGTERM');fs.rmSync(tmp,{recursive:true,force:true})}
}
run().catch(e=>{console.error(e);process.exitCode=1})

