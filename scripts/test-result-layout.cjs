// Optional real Chromium visual regression for the components themselves.
// Install Playwright in the test environment and use its Chromium, or:
// CHROMIUM_EXECUTABLE=/path/to/chromium node scripts/test-result-layout.cjs
// The fixture mocks only the signed-in profile and the final animation state.
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),Module=require('module')
const repo=path.resolve(__dirname,'..'), req=Module.createRequire(repo+'/package.json')
const ts=req('typescript'), React=req('react'), {renderToStaticMarkup}=req('react-dom/server')
const css=fs.readFileSync(repo+'/components/quiz/match-result-stage.module.css','utf8')
const oldResolve=Module._resolveFilename,oldLoad=Module._load
Module._resolveFilename=function(id,parent,...rest){if(id.startsWith('@/')) id=path.join(repo,id.slice(2));return oldResolve.call(this,id,parent,...rest)}
Module._load=function(id,parent,...rest){
 if(id==='@/components/auth-provider')return {useAuth:()=>({user:{uid:'test'},profile:{uid:'test',xp:282540}})}
 if(id==='next/link')return {__esModule:true,default:({children,href,...p})=>React.createElement('a',{href,...p},children)}
 if(id==='react-dom'&&parent?.filename.endsWith('match-result-stage.tsx'))return {...oldLoad.call(this,id,parent,...rest),createPortal:(el)=>el}
 if(id==='@/components/player-avatar')return {PlayerAvatar:()=>React.createElement('span',{style:{display:'inline-block',width:40,height:40,background:'#6eb29a',borderRadius:'50%'}})}
 if(id.endsWith('.module.css'))return {__esModule:true,default:new Proxy({},{get:(_,key)=>key})}
 return oldLoad.call(this,id,parent,...rest)
}
for(const ext of ['.ts','.tsx'])require.extensions[ext]=function(mod,p){
 let src=fs.readFileSync(p,'utf8')
 if(p.endsWith('match-result-stage.tsx')){
  src=src.replace('useState(false)','useState(true)')
  src=src.replace('const [value, setValue] = useState(from)','const [value, setValue] = useState(target)')
 }
 mod._compile(ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,p)
}
global.document={body:{}}
const {ResultScreen}=req('./components/quiz/result-screen.tsx')
const {DuelResultScreen}=req('./components/quiz/duel-result-screen.tsx')
const outcome={xpEarned:654,coinsEarned:24,oldXp:281886,newTotalXp:282540,oldCoins:997305899,newTotalCoins:997305923,newLevel:12,oldLevel:12,newStreak:1,oldStreak:0,unlockedAchievements:[],completedMissions:[],masteryAdvancements:[{slug:'portugal',added:2,level:2}]}
const props={result:{score:2304,correct:6,total:10,xp:654,euros:24,bestStreak:4},gameId:'test',onRestart:()=>{},categoryTitle:'Desafio Nacional',rewardOutcome:outcome,arena:'/images/lobby-armillary.webp'}
const eventProps={...props,categoryTitle:'História e Cultura de Portugal',gameType:'event',eventId:'porto-lisboa-duelo',eventOutcome:{team:'porto',teamName:'Invicta & Dragões',eventPointsAdded:2304,dailyMatchesToday:3,maxDailyMatches:10},rewardOutcome:{...outcome,xpEarned:123456,coinsEarned:100123,unlockedAchievements:[{id:'one',title:'Campeão',description:'Recompensa'}]}}
const duel={id:'test',questions:Array(10).fill({}),winnerUid:'test',playerA:{uid:'test',score:2304,displayName:'Nome de jogador muito longo',correctCount:6,level:12,district:'Vila Real'},playerB:{uid:'opponent',score:2100,displayName:'Adversário muito comprido',correctCount:5,level:12,district:'Castelo Branco'},rematch:{status:'pending',toUid:'test',fromName:'Adversário'}}
const pages={solo:renderToStaticMarkup(React.createElement(ResultScreen,props)),event:renderToStaticMarkup(React.createElement(ResultScreen,eventProps)),duel:renderToStaticMarkup(React.createElement(DuelResultScreen,{duel,uid:'test',me:duel.playerA,profile:{xp:282540},reward:{xp:0,euros:0,newXp:282540,oldXp:282540},onRequest:()=>{},onAccept:()=>{},onDecline:()=>{},onSearch:()=>{},onClaim:()=>{}}))}
async function main(){
 const executablePath=process.env.CHROMIUM_EXECUTABLE
 const {chromium:pw}=req('playwright')
 const browser=await pw.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage'],headless:true})
 const assets=fs.readFileSync(repo+'/public/images/launch-logo.webp').toString('base64')
 const layout=await browser.newPage({reducedMotion:'reduce'})
 for(const [w,h] of [[393,784],[360,640],[320,568],[412,915],[740,360],[1366,768]]){
  await layout.setViewportSize({width:w,height:h})
  for(const [kind,markup] of Object.entries(pages)){
   await layout.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;font:15px Arial,sans-serif}button,a{font:inherit}button{border:0}a{color:inherit}'+css+'</style>'+markup.replaceAll('/images/launch-logo.webp','data:image/webp;base64,'+assets))
   const r=await layout.evaluate(()=>{const q=s=>document.querySelector(s),box=e=>e?.getBoundingClientRect(),main=q('.main'),hero=q('.hero'),score=q('.score strong'),footer=q('.actions'),button=q('.primaryButton'),header=q('.masthead'),stage=q('.stage'),sr=box(score),hr=box(hero),mr=box(main),br=box(button),fr=box(footer),rr=box(stage);return {scroll:main.scrollHeight-main.clientHeight,overflow:main.scrollWidth-main.clientWidth,scoreClear:!sr||(sr.top>=hr.top-.5&&sr.bottom<=hr.bottom+.5&&sr.left>=mr.left&&sr.right<=mr.right),buttonVisible:br.top>=0&&br.bottom<=rr.bottom,footerVisible:fr.bottom<=rr.bottom,headerVisible:box(header).top>=rr.top,heroHeight:Math.round(hr.height)}})
   console.log(kind,w,h,JSON.stringify(r))
   assert(r.scoreClear&&r.buttonVisible&&r.footerVisible&&r.headerVisible&&r.overflow<=1)
   if(kind==='solo')assert(r.scroll<=1,'Solo main must not scroll at normal phone/desktop dimensions')
  }
 }
 await browser.close()
}
main().catch(e=>{console.error(e);process.exit(1)})
