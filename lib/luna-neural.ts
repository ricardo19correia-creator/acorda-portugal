import {spawn} from 'node:child_process'
import {join} from 'node:path'
import profiles from './call-voice-profiles.json'
import type {CallContact} from './luna'

/** A bounded, locally rendered original voice. The caller supplies only
 * server-authored dialogue and a known contact ID, never a reference voice. */
export function neuralCallSpeech(contact:CallContact,text:string):Promise<string>{
  if(!Object.hasOwn(profiles,contact.id)||!text.trim()||text.length>900)return Promise.reject(Error('Invalid call dialogue'))
  return new Promise((resolve,reject)=>{
    const dir=join(process.cwd(),'presenter-runtime','neural')
    const child=spawn(process.execPath,[join(dir,'runner.mjs'),'--profile',contact.id],{cwd:dir,env:{...process.env,OMP_NUM_THREADS:'1'},stdio:['pipe','pipe','pipe']})
    const chunks:Buffer[]=[];let size=0,done=false
    const finish=(error?:Error,wav?:Buffer)=>{if(done)return;done=true;clearTimeout(timer);error?reject(error):resolve(wav!.toString('base64'))}
    const timer=setTimeout(()=>{child.kill('SIGKILL');finish(Error('Call speech timeout'))},Math.min(19000,Math.max(12000,9000+text.length*38)))
    child.stdout.on('data',(b:Buffer)=>{size+=b.length;if(size>2000000){child.kill('SIGKILL');finish(Error('Call speech size'))}else chunks.push(b)})
    child.stderr.resume();child.on('error',finish);child.stdin.on('error',()=>{})
    child.on('close',code=>{const wav=Buffer.concat(chunks);if(code!==0||wav.length<10000||wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,12)!=='WAVE')return finish(Error('Call voice unavailable'));finish(undefined,wav)})
    child.stdin.end(text.replace(/[\r\n]+/g,' ')+'\n','utf8')
  })
}
