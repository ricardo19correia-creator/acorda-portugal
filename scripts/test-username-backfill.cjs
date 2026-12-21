const assert=require('node:assert/strict')
const fs=require('node:fs'),ts=require('typescript')
function load(f,require_) {
 const mod={exports:{}}
 const code=ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 new Function('module','exports','require',code)(mod,mod.exports,require_)
 return mod.exports
}
const policy=load('lib/username-policy.ts',require)
const {legacyNames}=load('lib/username-backfill.ts',name=>name==='@/lib/username-policy'?policy:require(name))
assert.deepEqual(legacyNames({name:'Nome Já Usado',displayName:'Nome Precedente',username:'legado@example.pt'},'users'),
 {primary:'nome ja usado',keys:['nome ja usado','nome precedente','legado']})
assert.deepEqual(legacyNames({name:'Novo jogador',usernamePending:true},'users'),{primary:'',keys:[]})
assert.deepEqual(legacyNames({displayName:'Público',name:'Outro'},'publicProfiles'),{primary:'publico',keys:['publico','outro']})
console.log('PASS: existing aliases are reserved without renaming; pending signups are not treated as legacy.')
