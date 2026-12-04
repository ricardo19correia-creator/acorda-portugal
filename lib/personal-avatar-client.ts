import { PERSONAL_AVATAR_MAX_BYTES, PERSONAL_AVATAR_MAX_SIDE } from './personal-avatar'

/** Prepare a bounded, metadata-free JPEG directly on the player's device. */
export async function preparePersonalAvatar(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.size > 20_000_000) {
    throw new Error('Escolhe uma fotografia JPG, PNG ou WEBP até 20 MB.')
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 50_000_000) {
      throw new Error('A fotografia é demasiado grande.')
    }
    const scale = Math.min(1, PERSONAL_AVATAR_MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Não foi possível preparar a imagem.')
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.9, 0.8, 0.65, 0.5]) {
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
      if (blob && blob.size <= PERSONAL_AVATAR_MAX_BYTES) return blob
    }
    throw new Error('Não foi possível reduzir esta fotografia.')
  } finally { URL.revokeObjectURL(url) }
}
