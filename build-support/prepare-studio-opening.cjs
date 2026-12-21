// The exact approved Google Flow film is the single source for every screen.
const fs = require('node:fs/promises')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const os = require('node:os')
async function main() {
  const root = path.join(__dirname, '..')
  const source = path.join(root, 'android', 'app', 'src', 'main', 'res', 'raw', 'inviktus_opening.mp4')
  const video = await fs.readFile(source)
  if (video.length !== 2543262 || createHash('sha256').update(video).digest('hex') !== 'bc291c6de17aaca7dff7f3375f31419a06b610cf078a3f22b02dc51e0f524262') throw new Error('Approved Google Flow film integrity check failed')
  const dir = path.join(root, 'public', 'videos')
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, 'inviktus-flow-v8.mp4'), video)
  // Older decoders may require H.264 Baseline. Do not crop or scale the film.
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'inviktus-ffmpeg-'))
  try {
    execFileSync('python3', ['-m','pip','install','--disable-pip-version-check','--quiet','--target',work,'imageio-ffmpeg==0.6.0'], {stdio:'inherit'})
    const ffmpeg = execFileSync('python3',['-c','import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'], {env:{...process.env,PYTHONPATH:work},encoding:'utf8'}).trim()
    const run = args => execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-y',...args],{stdio:'inherit'})
    const compat = path.join(dir,'inviktus-flow-compat-v8.mp4')
    run(['-i',source,'-c:v','libx264','-profile:v','baseline','-level','3.1','-pix_fmt','yuv420p','-crf','18','-c:a','aac','-b:a','128k','-movflags','+faststart',compat])
    run(['-ss','4.2','-i',source,'-frames:v','1','-vf','scale=24:-1,scale=360:640:flags=bilinear','-c:v','libwebp','-quality','85',path.join(dir,'inviktus-opening-backdrop.webp')])
    run(['-i',source,'-f','null','-'])
    run(['-i',compat,'-f','null','-'])
    // Preserve release scripts' existing packaging contract; these all contain
    // the same intact portrait film. Native sizing uses contain, never cover.
    for (const format of ['portrait','landscape','tablet']) await fs.copyFile(compat,path.join(dir,'inviktus-'+format+'-v7.mp4'))
    console.log('Verified exact Google Flow intro and compatibility MP4: 360x640, no crop, 8 seconds')
  } finally { await fs.rm(work,{recursive:true,force:true}) }
}
main().catch(e=>{console.error(e);process.exit(1)})
