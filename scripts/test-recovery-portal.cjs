const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const crypto = require('node:crypto')
const ts = require('typescript')
const source = fs.readFileSync(path.join(__dirname,'../app/recuperar-palavra-passe/route.ts'),'utf8')
const moduleMock = {exports:{}}
new Function('require','exports','module',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(require,moduleMock.exports,moduleMock)
async function run() {
  const response = moduleMock.exports.GET()
  const html = await response.text()
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]
  assert.ok(response.headers.get('content-security-policy').includes(crypto.createHash('sha256').update(script).digest('base64')))
  assert.equal(response.headers.get('referrer-policy'),'no-referrer')
  assert.match(response.headers.get('cache-control'),/no-store/)
  assert.match(response.headers.get('x-robots-tag'),/noindex/)
  assert.match(html,/autocomplete="new-password"/)
  assert.ok(!html.includes('analytics'))
  const wait = () => new Promise(resolve=>setImmediate(resolve))
  function view(query,answers) {
    const nodes=new Map(), calls=[], redirects=[],history=[]
    const el=id=>{if(!nodes.has(id))nodes.set(id,{id,hidden:false,textContent:'',value:'',type:'password',dataset:{},disabled:false,events:{},addEventListener(k,v){this.events[k]=v},setAttribute(){}});return nodes.get(id)}
    const doc={getElementById:el,querySelectorAll:()=>[]}
    const fetch=async (url, opts)=>{
      assert.ok(url.startsWith('https://identitytoolkit.googleapis.com/v1/accounts:resetPassword?key='))
      assert.ok(!url.includes('fake-attacker-key'))
      assert.equal(opts.referrerPolicy,'no-referrer')
      calls.push(JSON.parse(opts.body))
      const ans=answers.shift()
      if(ans instanceof Error)throw ans
      const {status=200,...data}=ans
      return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}})
    }
    const context={URLSearchParams,URL,Set,AbortController,setTimeout,clearTimeout,document:doc,fetch,location:{search:query,pathname:'/recuperar-palavra-passe',replace:u=>redirects.push(u)},history:{replaceState:(_a,_b,p)=>history.push(p)}}
    vm.runInNewContext(script,context)
    return {el,calls,redirects,history}
  }
  const token='mock_secure_reset_token_123'
  const query='?mode=resetPassword&oobCode='+token+'&apiKey=fake-attacker-key&continueUrl=https://evil.example'
  const valid={email:'player@example.test',requestType:'PASSWORD_RESET'}
  const ok=view(query,[valid,valid]); await wait()
  assert.equal(ok.el('password-form').hidden,false)
  assert.equal(ok.el('account-email').textContent,'pl•••@example.test')
  assert.deepEqual(ok.calls,[{oobCode:token}])
  assert.deepEqual(ok.history,['/recuperar-palavra-passe'])
  ok.el('new-password').value='example-pass-123';ok.el('confirm-password').value='mismatch';ok.el('new-password').events.input()
  assert.equal(ok.el('submit').disabled,true)
  ok.el('confirm-password').value='example-pass-123';ok.el('confirm-password').events.input()
  assert.equal(ok.el('submit').disabled,false)
  await ok.el('password-form').events.submit({preventDefault(){}})
  assert.equal(ok.calls.length,2)
  assert.deepEqual(ok.calls[1],{oobCode:token,newPassword:'example-pass-123'})
  assert.equal(ok.el('state').dataset.tone,'success')
  assert.equal(ok.el('new-password').value,'')
  assert.equal(ok.el('confirm-password').value,'')
  assert.equal(ok.el('state-action').href,'/entrar')
  const expired=view(query,[{status:400,error:{message:'EXPIRED_OOB_CODE'}}]);await wait()
  assert.equal(expired.el('password-form').hidden,true)
  assert.equal(expired.el('state-action').href,'/entrar?mode=reset')
  const network=view(query,[new Error('network'),valid]);await wait()
  assert.equal(network.el('retry').hidden,false)
  await network.el('retry').events.click()
  assert.equal(network.el('password-form').hidden,false)
  const missing=view('',[]);await wait();assert.equal(missing.calls.length,0);assert.equal(missing.el('state').dataset.tone,'error')
  const wrong=view(query,[{email:'player@example.test',requestType:'VERIFY_EMAIL'}]);await wait();assert.equal(wrong.el('password-form').hidden,true)
  const legacy=view('?mode=verifyEmail&oobCode='+token+'&apiKey=fake-attacker-key&continueUrl=https://evil.example',[]);await wait()
  assert.equal(legacy.calls.length,0)
  const legacyUrl=new URL(legacy.redirects[0]);assert.equal(legacyUrl.origin,'https://desafio-nacional-5fe71.firebaseapp.com');assert.ok(!legacyUrl.searchParams.has('continueUrl'));assert.notEqual(legacyUrl.searchParams.get('apiKey'),'fake-attacker-key')
  console.log('PASS: standalone secure headers, CSP hash, validated reset code, masked account, confirmation mismatch, successful save, password clearing, expired code, retry, missing code, wrong action, trusted legacy fallback and malicious redirect/API-key rejection.')
}
run().catch(error=>{console.error(error);process.exitCode=1})
