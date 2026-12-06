/** Test the HTML and cloud synchronization without using real credentials or sending email. */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const { sync, template, fieldPaths, matches } = require('../build-support/sync-recovery-email.cjs')
const config = resetPasswordTemplate => ({ notification: { sendEmail: {
  resetPasswordTemplate,
  verifyEmailTemplate: { subject: 'untouched' }, method: 'DEFAULT',
} } })
;(async () => {
  assert.equal(template.bodyFormat,'HTML')
  assert.equal((template.body.match(/href="%LINK%"/g)||[]).length,1)
  assert.ok(template.body.includes('recovery-arena.jpg'))
  assert.ok(template.body.includes('Não pediste esta alteração?'))
  assert.ok(!/<script|<iframe|on[a-z]+=|oobCode=|firebaseapp\.com/i.test(template.body))
  assert.equal(template.subject,'Recupera o acesso à tua conta | Acorda Portugal')
  for (const relativePath of ['public/images/email/recovery-arena.jpg','public/images/email/recovery-emblem.png']) {
    assert.ok(fs.statSync(path.join(__dirname,'..',relativePath)).size < 100000)
  }
  let requests=[], current=config({subject:'old'})
  const request = async (url, opts) => {
    requests.push({url,method:opts.method})
    assert.ok(url.startsWith('https://identitytoolkit.googleapis.com/admin/v2/projects/desafio-nacional-5fe71/config'))
    if (opts.method==='PATCH') {
      assert.deepEqual(new URL(url).searchParams.get('updateMask').split(','),fieldPaths)
      assert.ok(fieldPaths.every(p=>p.startsWith('notification.sendEmail.resetPasswordTemplate.')))
      const newContent=JSON.parse(opts.body)
      assert.deepEqual(Object.keys(newContent.notification.sendEmail),['resetPasswordTemplate'])
      current.notification.sendEmail.resetPasswordTemplate=newContent.notification.sendEmail.resetPasswordTemplate
    }
    return Response.json(current)
  }
  assert.equal((await sync({request,token:'mock'})).status,'VERIFIED_UPDATED')
  assert.equal(requests.map(r=>r.method).join(','),'GET,PATCH,GET')
  assert.equal(current.notification.sendEmail.verifyEmailTemplate.subject,'untouched')
  assert.ok(matches(current.notification.sendEmail.resetPasswordTemplate))
  requests=[]
  assert.equal((await sync({request,token:'mock'})).status,'VERIFIED_NO_CHANGE')
  assert.equal(requests.length,1)
  assert.equal((await sync({request:async()=>new Response('',{status:403}),token:'mock'})).status,'READ_FAILED')
  const failedPatch = async(_url,opts) => opts.method==='GET'?Response.json(config({subject:'old'})):new Response('',{status:400})
  assert.equal((await sync({request:failedPatch,token:'mock'})).status,'PATCH_FAILED')
  console.log('PASS: responsive email HTML, one real Firebase action placeholder, safe branding, scoped sync, idempotency, permission failure preservation.')
  const source=fs.readFileSync(path.join(__dirname,'../lib/password-recovery.ts'),'utf8')
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  let expectedError=null, calls=0
  const mod={exports:{}}
  new Function('require','exports','module',js)(id=>{
    assert.equal(id,'firebase/auth')
    return {sendPasswordResetEmail:async(auth,email)=>{
      assert.equal(auth.languageCode,'pt-PT'); assert.equal(email,'player@example.test'); calls++
      if(expectedError)throw expectedError
    }}
  },mod.exports,mod)
  const auth={languageCode:'en'}
  await mod.exports.requestPasswordRecovery(auth,' player@example.test ')
  expectedError={code:'auth/user-not-found'}
  await mod.exports.requestPasswordRecovery(auth,'player@example.test')
  expectedError={code:'auth/too-many-requests'}
  await assert.rejects(mod.exports.requestPasswordRecovery(auth,'player@example.test'))
  assert.equal(calls,3)
  console.log('PASS: recovery keeps Firebase native link, pt-PT locale, no user-not-found enumeration and genuine errors are preserved.')
})().catch(err=>{console.error(err);process.exitCode=1})
