// The cloud build generates the voice assets before Next.js copies public/.
// Local builds don't require external downloads; set LUNA_GENERATE_VOICE=1 to generate.
if (process.env.VERCEL === '1' || process.env.LUNA_GENERATE_VOICE === '1') {
  const { spawnSync } = require('node:child_process')
  const result = spawnSync('python3', ['build-support/generate-luna-voice.py'], { stdio: 'inherit' })
  if (result.error || result.status !== 0) {
    // Don't deploy a silent call. The previous working deployment remains active.
    console.error('Luna voice asset generation failed:', result.error || result.status)
    process.exit(1)
  }
}
