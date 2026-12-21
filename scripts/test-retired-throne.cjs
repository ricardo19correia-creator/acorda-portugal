const assert = require('node:assert/strict')
const fs = require('node:fs');const path=require('node:path')
const ts=require('typescript');const root=path.resolve(__dirname,'..')
const loaded=new Map(), injected={}
function load(file) {
  file=path.resolve(root,file); if(loaded.has(file))return loaded.get(file).exports
  const mod={exports:{}};loaded.set(file,mod)
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText
  new Function('require','exports','module',code)(name=>{
    if(name in injected)return injected[name]
    if(name.startsWith('@/')||name.startsWith('.')){
      const base=name.startsWith('@/')?path.join(root,name.slice(2)):path.resolve(path.dirname(file),name)
      const resolved=[base,base+'.ts',base+'.tsx',path.join(base,'index.ts')].find(x=>fs.existsSync(x)&&fs.statSync(x).isFile())
      if(resolved?.endsWith('.ts')||resolved?.endsWith('.tsx'))return load(resolved)
      if(resolved)return require(resolved)
    }
    return require(name)
  },mod.exports,mod)
  return mod.exports
}
const catalog=load('lib/shop-catalog.ts')
const arenas=load('src/data/shopArenas.ts')
const journey=load('lib/journey.ts')
const retired='arena_sala_do_trono'
assert.equal(arenas.getArenaById(retired).available,false)
assert.equal(arenas.getArenaById('arena_trono_real').id,retired)
assert.match(arenas.getArenaById(retired).gameImage,/Sala do Trono/)
assert.equal(catalog.getShopCatalogItem(retired).active,false)
assert.equal(catalog.getShopCatalogItem('arena_trono_real').active,false)
assert.ok(!catalog.getShopItemsByType('arena').some(arena=>arena.id===retired))
assert.match(fs.readFileSync(path.join(root,'app/loja/page.tsx'),'utf8'),/shopArenas\.filter\(a => a\.available !== false\)/)
assert.equal(journey.journeyReward(journey.JOURNEY_MAX).item,'arena_journey_1000')
assert.equal(journey.journeyReward(journey.JOURNEY_MAX).coins,25000)
assert.equal(catalog.getShopCatalogItem('arena_journey_1000').currency,'merit')
assert.equal(arenas.getArenaById('arena_journey_1000').unlockCondition,'Jornada · nível 2027')

console.log('Passou: compra retirada, arena antiga preservada e prémio do nível 2027 exclusivo por mérito.')
