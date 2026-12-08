const {spawnSync}=require('node:child_process')
if(process.platform==='linux'||process.env.VERCEL==='1'){
  const r=spawnSync('python3',['build-support/prepare-presenter-neural.py'],{stdio:'inherit'})
  if(r.error||r.status!==0)process.exit(1)
}
