import type { AttachedImage } from 'mediabunny'

const SIZE = 600
const YOUTUBE_COVER = '/hqdefault.jpg'

async function fetchImage(url: string): Promise<ImageBitmap | null> {
  const response = await fetch(url).catch(() => null)
  return response?.ok ? createImageBitmap(await response.blob()).catch(() => null) : null
}

/** Square cover for the file's tags. A missing cover never stops a download. */
export const loadCover = (url?: string): Promise<AttachedImage[]> =>
  url ? createCover(url).catch(() => []) : Promise.resolve([])

async function createCover(url: string): Promise<AttachedImage[]> {
  const large = url.endsWith(YOUTUBE_COVER) ? await fetchImage(url.replace(YOUTUBE_COVER, '/maxresdefault.jpg')) : null
  const image = large ?? (await fetchImage(url))
  if (!image) return []

  // YouTube's small cover has black bars that take a quarter of its height.
  const bars = !large && url.endsWith(YOUTUBE_COVER) ? 0.75 : 1
  const side = Math.min(image.width, image.height * bars)
  const size = Math.min(SIZE, Math.round(side))
  const canvas = new OffscreenCanvas(size, size)
  canvas.getContext('2d')!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size)
  image.close()
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
  return [{ data: new Uint8Array(await blob.arrayBuffer()), mimeType: 'image/jpeg', kind: 'coverFront' }]
}
