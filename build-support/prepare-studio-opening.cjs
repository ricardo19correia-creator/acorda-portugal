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
    // Compose one continuous video, extending actual frame-edge pixels.
    // The full original square is preserved. The extra scenery alone can
    // be cropped when fitting different screen sizes. No CSS masks or frames.
    for (const [name, w, h] of [['portrait',720,1920],['landscape',1920,720],['tablet',720,720]]) {
      const side = Math.min(w,h)
      const x = (w-side)/2, y = (h-side)/2
      const filter = 'scale='+side+':'+side+',pad='+w+':'+h+':'+x+':'+y+':color=black'+(x||y?',fillborders=left='+x+':right='+x+':top='+y+':bottom='+y+':mode=smear':'')+',format=yuv420p'
      const dest = path.join(dir,'inviktus-'+name+'-v7.mp4')
      run(['-i',source,'-vf',filter,'-c:v','libx264','-profile:v','baseline','-level','4.1','-preset','fast','-crf','20','-movflags','+faststart','-an',dest])
      run(['-i',dest,'-f','null','-'])
      run(['-i',dest,'-vf','fps=20,scale=iw*2/3:ih*2/3','-an','-c:v','libwebp_anim','-quality','75','-loop','1',path.join(dir,'inviktus-'+name+'-motion-v7.webp')])
      run(['-i',dest,'-frames:v','1',path.join(dir,'inviktus-'+name+'-frame-v7.jpg')])
      console.log('Inviktus continuous video: '+name+' '+w+'x'+h)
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
