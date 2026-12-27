import type { AVIFModule } from '@jsquash/avif/codec/enc/avif_enc.js'
import { AppError } from '../../../lib/errors.ts'
import type { Quality } from './output.ts'

const JPEG_QUALITY: Record<Quality, number> = { best: 98, balanced: 82, small: 60 }
const WEBP_QUALITY: Record<Quality, number> = { best: 100, balanced: 82, small: 60 }
const AVIF_QUALITY: Record<Quality, number> = { best: 100, balanced: 62, small: 42 }

let avif: Promise<AVIFModule> | undefined

/** Loads the encoder without threads, because pictures already run in parallel. */
function loadAvif(): Promise<AVIFModule> {
  avif ??= import('@jsquash/avif/codec/enc/avif_enc.js').then(({ default: load }) => load({ noInitialRun: true }))
  return avif
}

// Each encoder is loaded the first time it is needed.
/** A JPG always loses something, so the best quality keeps at least all the colour detail. */
export async function encodeJpeg(image: ImageData, quality: Quality): Promise<ArrayBuffer> {
  const { default: encode } = await import('@jsquash/jpeg/encode.js')
  return encode(image, { quality: JPEG_QUALITY[quality], ...(quality === 'best' && { auto_subsample: false, chroma_subsample: 1 }) })
}

/** The best quality keeps every pixel as it was. */
export async function encodeWebp(image: ImageData, quality: Quality): Promise<ArrayBuffer> {
  const { default: encode } = await import('@jsquash/webp/encode.js')
  return encode(image, { quality: WEBP_QUALITY[quality], lossless: quality === 'best' ? 1 : 0 })
}

/** The best quality keeps every pixel as it was. */
export async function encodeAvif({ data, width, height }: ImageData, quality: Quality): Promise<ArrayBuffer> {
  const [encoder, { defaultOptions }] = await Promise.all([loadAvif(), import('@jsquash/avif/meta.js')])
  const options = { ...defaultOptions, quality: AVIF_QUALITY[quality], speed: 8, ...(quality === 'best' && { lossless: true, subsample: 3 }) }
  const result = encoder.encode(new Uint8Array(data.buffer), width, height, options)
  if (!result) throw new AppError('memory')
  return result.buffer as ArrayBuffer
}

// Higher levels save about 5% and take many times longer, so large pictures use the fast ones.
const pngLevel = (pixels: number): number => {
  if (pixels > 5_000_000) return 0
  return pixels > 1_500_000 ? 1 : 2
}

/** Writes a PNG with the same pixels in less space. It also accepts a finished PNG, with its number of pixels. */
export async function encodePng(image: ImageData | Uint8Array, pixels: number): Promise<Uint8Array<ArrayBuffer>> {
  const level = pngLevel(pixels)
  const { default: init, optimise, optimise_raw } = await import('@jsquash/oxipng/codec/pkg/squoosh_oxipng.js')
  await init()
  const result = image instanceof ImageData ? optimise_raw(image.data, image.width, image.height, level, false, false) : optimise(image, level, false, false)
  return result as Uint8Array<ArrayBuffer>
}
