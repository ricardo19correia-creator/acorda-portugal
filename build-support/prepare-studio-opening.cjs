// Use the exact approved INVIKTUS STUDIOS film bundled in the Android app.
const fs = require('node:fs/promises')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const os = require('node:os')
async function main() {
  const video = await fs.readFile(path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res', 'raw', 'inviktus_opening.mp4'))
  const sha = createHash('sha256').update(video).digest('hex')
  if (video.length !== 894686 || sha !== '2ce35d51a2622f5712ff88ddca3be4f04b4955705766ab6b99ff3d28c0c8994f') {
    throw new Error('Inviktus approved film integrity check failed')
  }
  const dir = path.join(__dirname, '..', 'public', 'videos')
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, 'inviktus-studios-origem-v4.mp4'), video)
  await fs.rm(path.join(dir, 'studio-opening-v1.webm'), { force: true })
  console.log('Inviktus opening: verified original MP4, 8 seconds, ' + video.length + ' bytes')
  // Make a smaller baseline H.264 variant without an audio track for legacy
  // Android WebViews and a full-motion fallback independent of video autoplay.
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'inviktus-ffmpeg-'))
  try {
    execFileSync('python3', ['-m', 'pip', 'install', '--disable-pip-version-check', '--quiet', '--target', work, 'imageio-ffmpeg==0.6.0'], { stdio: 'inherit' })
    const ffmpeg = execFileSync('python3', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'], { env: { ...process.env, PYTHONPATH: work }, encoding: 'utf8' }).trim()
    const source = path.join(dir, 'inviktus-studios-origem-v4.mp4')
    const run = (args) => execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' })
    const mobile = path.join(dir, 'inviktus-android-v4.mp4')
    const fallback = path.join(dir, 'inviktus-motion-v4.webp')
    const poster = path.join(dir, 'inviktus-frame-v4.jpg')
    run(['-i', source, '-vf', 'scale=720:720', '-c:v', 'libx264', '-profile:v', 'baseline', '-level', '3.1', '-pix_fmt', 'yuv420p', '-preset', 'fast', '-crf', '22', '-movflags', '+faststart', '-an', mobile])
    run(['-i', source, '-vf', 'fps=20,scale=640:640', '-an', '-c:v', 'libwebp_anim', '-quality', '76', '-loop', '1', fallback])
    run(['-ss', '0', '-i', source, '-frames:v', '1', '-vf', 'scale=720:720', poster])
    // Render dedicated full-bleed compositions from the approved square master.
    // The full-resolution foreground is never stretched or clipped. The scene
    // behind it is extended to the target frame with a soft cinematic blend.
    for (const [name, w, h] of [['portrait',720,1560],['landscape',1280,720],['tablet',960,1280]]) {
      const side = Math.min(w,h)
      const graph = '[0:v]split=2[scene][art];[scene]scale='+w+':'+h+':force_original_aspect_ratio=increase,crop='+w+':'+h+',gblur=sigma=30,eq=brightness=-0.08[bg];[art]scale='+side+':'+side+':force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2:format=auto,format=yuv420p[out]'
      const dest = path.join(dir,'inviktus-'+name+'-v5.mp4')
      run(['-i',source,'-filter_complex_threads','1','-filter_complex',graph,'-map','[out]','-c:v','libx264','-profile:v','baseline','-level','4.0','-preset','fast','-crf','20','-movflags','+faststart','-an',dest])
      run(['-i',dest,'-f','null','-'])
      console.log('Inviktus screen composition: '+name+' '+w+'x'+h)
    }
    // Validate the mobile video decodes and the non-looping fallback contains
    // the entire eight-second film, not a static placeholder.
    run(['-i', mobile, '-f', 'null', '-'])
    const webp = await fs.readFile(fallback)
    let frames = 0, duration = 0, loop = -1
    for (let offset = 12; offset + 8 <= webp.length;) {
      const type = webp.toString('ascii', offset, offset + 4)
      const size = webp.readUInt32LE(offset + 4)
      if (type === 'ANIM') loop = webp.readUInt16LE(offset + 12)
      if (type === 'ANMF') { frames++; duration += webp.readUIntLE(offset + 20, 3) }
      offset += 8 + size + (size % 2)
    }
    if (frames < 100 || duration !== 8000 || loop !== 1) throw new Error('Inviktus animation incomplete: ' + frames + ' frames / ' + duration + 'ms / loop ' + loop)
    console.log('Inviktus Android: H.264 Baseline 720p validated; fallback ' + frames + ' frames / ' + duration + 'ms')
  } finally { await fs.rm(work, { recursive: true, force: true }) }
}
main().catch(e => { console.error(e); process.exit(1) })
