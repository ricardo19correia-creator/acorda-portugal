// Adapt already approved arena art for email clients; no tracking or remote fonts.
const fs = require('node:fs/promises')
const path = require('node:path')
const sharp = require('sharp')
async function main() {
  const root = path.join(__dirname, '..', 'public')
  const target = path.join(root, 'images', 'email')
  await fs.mkdir(target, { recursive: true })
  await sharp(path.join(root, 'images', 'lobby-arena-landscape.webp'))
    .resize(840, 360, { fit: 'cover', position: 'centre' })
    .jpeg({ quality: 83, mozjpeg: true })
    .toFile(path.join(target, 'recovery-arena.jpg'))
  await sharp(path.join(root, 'logo-oficial.png'))
    .resize(108, 108, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toFile(path.join(target, 'recovery-emblem.png'))
  console.log('[recovery-email] Static brand artwork prepared.')
}
main().catch(() => { console.error('[recovery-email] Artwork preparation failed.'); process.exitCode = 1 })
