// Verified call assets are generated after the pinned neural runtime is ready.
const {spawnSync}=require('node:child_process')
const result=spawnSync('python3',['build-support/generate-luna-voice.py'],{stdio:'inherit'})
if(result.error||result.status!==0)process.exit(1)
