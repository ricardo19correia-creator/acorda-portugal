const {spawnSync}=require('node:child_process')
// The generated Linux runtime is traced into the voice function, never served
// as public assets or downloaded on a player's device.
if(process.platform==='linux'||process.env.VERCEL==='1'){
  const r=spawnSync('python3',['build-support/prepare-presenter-voice.py'],{stdio:'inherit'})
  if(r.error||r.status!==0)process.exit(1)
}
