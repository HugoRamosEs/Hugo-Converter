import { FORMATS, MIME, type ImageFormat } from './output.ts'

const VECTOR_SIDE = 1024

export const ACCEPTED = 'image/*,.heic,.heif'

// Windows does not know the type of iPhone photos, so their name is checked too.
const isHeic = ({ name, type }: File): boolean => /hei[cf]/.test(type) || /\.hei[cf]$/i.test(name)

export const isImage = (file: File): boolean => file.type.startsWith('image/') || isHeic(file)

/** Format closest to the one the picture already has. */
export function ownFormat(file: File): ImageFormat {
  if (isHeic(file)) return 'jpg'
  return FORMATS.find((format) => MIME[format] === file.type) ?? 'png'
}

/** The usual change: photos of a phone to JPG, PNG to WebP and everything else to PNG, which loses nothing. */
export function suggestedFormat(file: File): ImageFormat {
  if (isHeic(file)) return 'jpg'
  return file.type === MIME.png ? 'webp' : 'png'
}

/** Vectors and icons can only be drawn by the page itself, so they become a PNG before the workers read them. */
export async function toReadable(file: File): Promise<Blob> {
  if (!/svg|icon/.test(file.type)) return file
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const { width, height } = image
    // Vectors have no real size, so small ones are drawn larger.
    const scale = file.type.includes('svg') ? Math.max(1, VECTOR_SIDE / Math.max(width, height, 1)) : 1
    const canvas = document.createElement('canvas')
    canvas.width = Math.round((width || VECTOR_SIDE) * scale)
    canvas.height = Math.round((height || VECTOR_SIDE) * scale)
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('empty'))), 'image/png'))
  } finally {
    URL.revokeObjectURL(url)
  }
}
