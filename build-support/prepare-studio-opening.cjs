// Assemble the exact approved 1080p MP4, without transcoding or downloading.
const fs = require('node:fs/promises')
const path = require('node:path')
const { createHash } = require('node:crypto')
async function main() {
  const parts = await Promise.all(Array.from({ length: 8 }, (_, i) =>
    fs.readFile(path.join(__dirname, 'inviktus-video', i + '.bin'))))
  const video = Buffer.concat(parts)
  const sha = createHash('sha256').update(video).digest('hex')
  if (video.length !== 3208616 || sha !== 'a328b44c86de311fb173e7f5a0f3b7283f8ca043954fd4c82d367f2765742f0b') {
    throw new Error('Inviktus approved film integrity check failed')
  }
  const dir = path.join(__dirname, '..', 'public', 'videos')
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, 'inviktus-studio-cinematic-3d.mp4'), video)
  await fs.rm(path.join(dir, 'studio-opening-v1.webm'), { force: true })
  console.log('Inviktus opening: verified original MP4, 8 seconds, ' + video.length + ' bytes')
}
main().catch(e => { console.error(e); process.exit(1) })
