// Production-only, narrowly-scoped, idempotent Firebase Auth template sync.
// Uses the existing service account in the build. Never logs credentials,
// configuration, email addresses, or action codes; does not send any email.
const fs = require('node:fs')
const path = require('node:path')
const { cert } = require('firebase-admin/app')
const project = 'desafio-nacional-5fe71'
const template = {
  senderDisplayName: 'Acorda Portugal',
  subject: 'Recupera o acesso à tua conta | Acorda Portugal',
  bodyFormat: 'HTML',
  body: fs.readFileSync(path.join(__dirname, '..', 'emails', 'password-recovery.html'), 'utf8').trim(),
}
const fieldPaths = Object.keys(template).map(key => 'notification.sendEmail.resetPasswordTemplate.' + key)
const configUrl = 'https://identitytoolkit.googleapis.com/admin/v2/projects/' + project + '/config'
const extractTemplate = data => data?.notification?.sendEmail?.resetPasswordTemplate
function matches(t) {
  return Boolean(t && t.subject === template.subject && t.senderDisplayName === template.senderDisplayName &&
    t.bodyFormat === 'HTML' && typeof t.body === 'string' &&
    t.body.includes('%LINK%') && t.body.includes('recovery-arena.jpg') &&
    t.body.includes('REDEFINIR PALAVRA-PASSE') && t.body.includes('Recupera o acesso.'))
}
async function sync({ request, token }) {
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }
  const get = () => request(configUrl, { headers, signal: AbortSignal.timeout(20000), method: 'GET' })
  const before = await get()
  if (!before.ok) return { status: 'READ_FAILED', http: before.status }
  const previous = extractTemplate(await before.json())
  if (matches(previous) && previous.body === template.body) return { status: 'VERIFIED_NO_CHANGE' }
  const patch = await request(configUrl + '?updateMask=' + encodeURIComponent(fieldPaths.join(',')), {
    method: 'PATCH',
    headers,
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({ notification: { sendEmail: { resetPasswordTemplate: template } } }),
  })
  if (!patch.ok) return { status: 'PATCH_FAILED', http: patch.status }
  const check = await get()
  if (!check.ok) return { status: 'VERIFY_FAILED', http: check.status }
  return { status: matches(extractTemplate(await check.json())) ? 'VERIFIED_UPDATED' : 'VERIFY_MISMATCH' }
}
function privateKey(raw) {
  let key = raw.trim()
  while ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) key = key.slice(1,-1).trim()
  if (key.startsWith('{')) key = JSON.parse(key).private_key
  if (!key.includes('BEGIN') && key.length > 500) key = Buffer.from(key, 'base64').toString('utf8')
  return key.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\\r/g, '\n').trim()
}
async function main() {
  if (process.env.VERCEL !== '1' || process.env.VERCEL_ENV !== 'production' || process.env.VERCEL_GIT_COMMIT_REF !== 'main') {
    console.log('[recovery-email] Cloud sync skipped outside main production.'); return
  }
  if (process.env.FIREBASE_PROJECT_ID !== project || !process.env.FIREBASE_CLIENT_EMAIL || !process.env.FIREBASE_PRIVATE_KEY) {
    console.warn('[recovery-email] Cloud sync blocked: project/credentials unavailable.'); return
  }
  try {
    const credential = cert({ projectId: project, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: privateKey(process.env.FIREBASE_PRIVATE_KEY) })
    const { access_token } = await credential.getAccessToken()
    const result = await sync({ request: fetch, token: access_token })
    console.log('[recovery-email] Firebase status:', result.status, result.http || '')
  } catch {
    // Keep the existing working recovery provider if configuration is not available.
    console.warn('[recovery-email] Cloud sync failed; existing recovery provider remains available.')
  }
}
module.exports = { sync, template, fieldPaths, matches }
if (require.main === module) void main()
