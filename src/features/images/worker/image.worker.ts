import resize from '@jsquash/resize'
import { serve } from '../../../lib/worker-host.ts'
import { encodeBmp, encodeIco } from '../lib/containers.ts'
import { canvasOf, decode, shrink, squareOf } from '../lib/decode.ts'
import { editedSize, frameOf, isEdited, type Edits, type Size } from '../lib/edits.ts'
import { encodeAvif, encodeJpeg, encodePng, encodeWebp } from '../lib/encode.ts'
import { repackJpeg } from '../lib/jpeg.ts'
import { cutOut, MASK_SIDE } from '../lib/matte.ts'
import { hasTransparency, iconSizes, MIME, targetSize, type Settings } from '../lib/output.ts'
import type { ConvertTask, Converted, ImageResult, ImageTask, Opened, OpenTask } from '../lib/tasks.ts'

const PREVIEW_SIDE = 1600

serve<ImageTask, ImageResult>((task) => (task.type === 'open' ? open(task) : convert(task)))

async function open({ file }: OpenTask): Promise<Opened> {
  const { bitmap, native } = await decode(file)
  const { width, height } = bitmap
  const preview = await shrink(bitmap, PREVIEW_SIDE).canvas.convertToBlob({ type: 'image/webp', quality: 0.9 })
  // Later steps read this copy, so the slow decoder only runs once.
  const source = native ? file : await shrink(bitmap, Infinity).canvas.convertToBlob()
  bitmap.close()
  return { source, size: { width, height }, preview }
}

async function convert({ source, original, edits, mask, settings }: ConvertTask): Promise<Converted> {
  const { format } = settings
  const sameFormat = original.type === MIME[format]
  const { bitmap } = await decode(source)
  const target = targetSize(editedSize(edits, bitmap), settings)
  const untouched = !isEdited(edits) && target.width === bitmap.width && target.height === bitmap.height

  // A file with no changes is rewritten from its own bytes, which keeps its colours exact.
  const repack = sameFormat && untouched ? repackerOf(settings) : undefined
  if (repack) {
    bitmap.close()
    const data = await repack(new Uint8Array(await original.arrayBuffer()), target.width * target.height)
    return { file: data ? smallest(original, data, MIME[format]) : original }
  }

  const drawn = draw(bitmap, edits, mask, !hasTransparency(format))
  bitmap.close()
  if (format === 'ico') return { file: await makeIcon(drawn, target) }

  const image = await scale(drawn, target)
  if (format === 'bmp') return { file: encodeBmp(image) }
  const data = await encode(image, settings)
  return { file: untouched && sameFormat ? smallest(original, data, MIME[format]) : new Blob([data], { type: MIME[format] }) }
}

type Repacker = (data: Uint8Array, pixels: number) => Uint8Array<ArrayBuffer> | undefined | Promise<Uint8Array<ArrayBuffer>>

/** Formats that can take less space without decoding the picture, so nothing is lost. */
function repackerOf({ format, quality }: Settings): Repacker | undefined {
  if (format === 'png') return encodePng
  return MIME[format] === MIME.jpg && quality === 'best' ? repackJpeg : undefined
}

/** A file that is already well compressed could grow, so the original wins. */
const smallest = (original: File, data: BlobPart & { byteLength: number }, type: string): Blob =>
  data.byteLength < original.size ? new Blob([data], { type }) : original

/** Applies the edits and returns the visible pixels. */
function draw(bitmap: ImageBitmap, edits: Edits, mask: Uint8Array | undefined, opaque: boolean): ImageData {
  const { width, height } = editedSize(edits, bitmap)
  const frame = frameOf(edits, bitmap)
  const context = canvasOf(width, height)
  context.translate((0.5 - edits.crop.x) * frame.width, (0.5 - edits.crop.y) * frame.height)
  context.rotate((edits.tilt * Math.PI) / 180)
  context.scale(edits.flipX ? -1 : 1, edits.flipY ? -1 : 1)
  context.rotate((edits.quarter * Math.PI) / 2)
  context.drawImage(edits.cutout && mask ? removeBackground(bitmap, mask) : bitmap, -bitmap.width / 2, -bitmap.height / 2)
  if (opaque) {
    context.resetTransform()
    context.globalCompositeOperation = 'destination-over'
    context.fillStyle = '#fff'
    context.fillRect(0, 0, width, height)
  }
  return context.getImageData(0, 0, width, height)
}

function removeBackground(bitmap: ImageBitmap, mask: Uint8Array): OffscreenCanvas {
  const context = canvasOf(bitmap.width, bitmap.height)
  context.drawImage(bitmap, 0, 0)
  const picture = context.getImageData(0, 0, bitmap.width, bitmap.height)
  cutOut(picture, squareOf(bitmap, MASK_SIDE), mask)
  context.putImageData(picture, 0, 0)
  return context.canvas
}

const scale = async (image: ImageData, { width, height }: Size): Promise<ImageData> =>
  image.width === width && image.height === height ? image : resize(image, { width, height })

async function makeIcon(image: ImageData, target: Size): Promise<Blob> {
  const ratio = target.width / target.height
  const images = []
  for (const size of iconSizes(target)) {
    // Icons are square, so the picture is centred on a transparent background.
    const width = Math.max(1, Math.round(size * Math.min(1, ratio)))
    const height = Math.max(1, Math.round(size * Math.min(1, 1 / ratio)))
    const context = canvasOf(size, size)
    context.putImageData(await scale(image, { width, height }), Math.round((size - width) / 2), Math.round((size - height) / 2))
    images.push({ size, png: await encodePng(context.getImageData(0, 0, size, size), size * size) })
  }
  return encodeIco(images)
}

async function encode(image: ImageData, { format, quality }: Settings): Promise<ArrayBuffer | Uint8Array<ArrayBuffer>> {
  if (format === 'png') return encodePng(image, image.width * image.height)
  if (format === 'webp') return encodeWebp(image, quality)
  if (format === 'avif') return encodeAvif(image, quality)
  return encodeJpeg(image, quality)
}
