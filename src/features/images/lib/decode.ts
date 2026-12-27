import { AppError } from '../../../lib/errors.ts'

/** Mark near the start of iPhone photos. */
const isHeic = (header: string): boolean => /ftyp(hei[cfmsx]|hev[cmsx]|mif1|msf1)/.test(header)

/** Only Safari reads HEIC, so other browsers load a decoder for it. */
async function decodeHeic(file: Blob): Promise<ImageBitmap> {
  const { default: load } = await import('libheif-js/libheif-wasm/libheif-bundle.mjs')
  const { HeifDecoder } = await load()
  const [image] = new HeifDecoder().decode(new Uint8Array(await file.arrayBuffer()))
  if (!image) throw new AppError('unreadable')
  const target = new ImageData(image.get_width(), image.get_height())
  const pixels = await new Promise<ImageData | null>((resolve) => image.display(target, resolve))
  if (!pixels) throw new AppError('unreadable')
  return createImageBitmap(pixels)
}

/** Opens a picture and turns it as its camera says. */
export async function decode(file: Blob): Promise<{ bitmap: ImageBitmap; native: boolean }> {
  try {
    return { bitmap: await createImageBitmap(file), native: true }
  } catch {
    const header = await file.slice(0, 12).text()
    if (!isHeic(header)) throw new AppError('unreadable')
    return { bitmap: await decodeHeic(file), native: false }
  }
}

export function canvasOf(width: number, height: number): OffscreenCanvasRenderingContext2D {
  const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })
  if (!context) throw new AppError('memory')
  context.imageSmoothingQuality = 'high'
  return context
}

/** Copy of a picture whose longest side is not above `limit`. */
export function shrink(bitmap: ImageBitmap, limit: number): OffscreenCanvasRenderingContext2D {
  const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height))
  const context = canvasOf(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)))
  context.drawImage(bitmap, 0, 0, context.canvas.width, context.canvas.height)
  return context
}

/** The small square copy that the model and the mask work with. */
export function squareOf(bitmap: ImageBitmap, side: number): ImageData {
  const context = canvasOf(side, side)
  context.drawImage(bitmap, 0, 0, side, side)
  return context.getImageData(0, 0, side, side)
}
