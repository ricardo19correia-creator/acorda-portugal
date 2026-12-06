import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { getAdminCredentials, formatPrivateKey } from './firebase-admin'
import { decodeProgressShare, type ProgressShare } from './progress-share'

/** Domain-separated signing material, never transmitted to the client. A
 * dedicated secret can be supplied without changing the app or Firebase. */
function signingKey() {
  const dedicated=process.env.PROGRESS_SHARE_SECRET
  if(dedicated)return createHmac('sha256',dedicated).update('acorda-portugal/progress-share/v1').digest()
  const raw=getAdminCredentials().rawKey
  if(!raw)throw new Error('Partilha indisponível')
  return createHmac('sha256',formatPrivateKey(raw)).update('acorda-portugal/progress-share/v1').digest()
}
export function signProgressShare(progress:ProgressShare) {
  const payload=Buffer.from(JSON.stringify(progress),'utf8').toString('base64url')
  const signature=createHmac('sha256',signingKey()).update(payload).digest('base64url')
  return payload+'.'+signature
}
export function verifyProgressShare(token:string):ProgressShare|null {
  try {
    if(token.length>2400||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token))return null
    const [payload,signature]=token.split('.')
    const expected=createHmac('sha256',signingKey()).update(payload).digest()
    const received=Buffer.from(signature,'base64url')
    if(received.toString('base64url')!==signature||received.length!==expected.length||!timingSafeEqual(received,expected))return null
    return decodeProgressShare(encodeURIComponent(Buffer.from(payload,'base64url').toString('utf8')))||null
  } catch{return null}
}
