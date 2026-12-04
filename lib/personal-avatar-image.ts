import sharp from 'sharp'
import { PERSONAL_AVATAR_MAX_BYTES, PERSONAL_AVATAR_MAX_SIDE } from './personal-avatar'

/** Decode and re-encode JPEGs server-side: strips metadata and rejects malformed/oversize input. */
export async function sanitizePersonalAvatar(input: Buffer): Promise<Buffer> {
  if (!input.length || input.length > PERSONAL_AVATAR_MAX_BYTES || input[0] !== 0xff || input[1] !== 0xd8) {
    throw new Error('Imagem JPEG inválida.')
  }
  const image = sharp(input, { limitInputPixels: PERSONAL_AVATAR_MAX_SIDE ** 2, failOn: 'error' })
  const info = await image.metadata()
  if (info.format !== 'jpeg' || !info.width || !info.height ||
      info.width > PERSONAL_AVATAR_MAX_SIDE || info.height > PERSONAL_AVATAR_MAX_SIDE) {
    throw new Error('Imagem inválida ou demasiado grande.')
  }
  return image.rotate().resize({ width: PERSONAL_AVATAR_MAX_SIDE, height: PERSONAL_AVATAR_MAX_SIDE, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#0f172a' }).jpeg({ quality: 85, mozjpeg: true }).toBuffer()
}
