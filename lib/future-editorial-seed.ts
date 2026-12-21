import { gunzipSync } from 'node:zlib'
import { parseOfficialEdition, type PublishedEdition } from './future-daily-edition'

let checked:string|undefined
let candidate:PublishedEdition|null=null

/** The real edition, including the hidden AI choices, is never shipped in the public repo. */
export function readFutureEditorialSeed():PublishedEdition|null {
  const encoded=process.env.FUTURE_EDITORIAL_SEED
  if(!encoded||encoded.length>60_000)return null
  if(encoded===checked)return candidate
  checked=encoded
  candidate=null
  try{
    const json=JSON.parse(gunzipSync(Buffer.from(encoded,'base64'),{maxOutputLength:750_000}).toString('utf8'))
    if(typeof json?.id==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(json.id))
      candidate=parseOfficialEdition(json,json.id)
  } catch { /* Invalid seeds never open a game. */ }
  return candidate
}
