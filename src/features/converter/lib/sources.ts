import { BlobSource, CustomSource } from 'mediabunny'
import { chunkSizeOf } from '../../../lib/chunks.ts'
import { AppError } from '../../../lib/errors.ts'
import type { MediaFormat } from '../../../lib/types.ts'
import { getBytes } from './api.ts'

const CHUNKS_AHEAD = 4
const CHUNKS_KEPT = 8
const SEGMENTS_AT_ONCE = 6

export interface Progress {
  received: number
  total: number
  /** True while YouTube refuses requests and nothing arrives. */
  blocked: boolean
}

/** Reads a YouTube file in parallel chunks, keeping only the latest ones in memory. */
export function rangedSource(id: string, { itag, size }: MediaFormat, progress: Progress): CustomSource {
  const chunks = new Map<number, Promise<Uint8Array>>()
  const counted = new Set<number>()
  const chunkSize = chunkSizeOf(size)
  const last = Math.floor((size - 1) / chunkSize)
  progress.total += size

  const load = (index: number): Promise<Uint8Array> => {
    const cached = chunks.get(index)
    chunks.delete(index)
    const chunk = cached ?? download(index)
    // Re-inserting marks the chunk as recently used.
    chunks.set(index, chunk)
    return chunk
  }

  const download = (index: number): Promise<Uint8Array> => {
    const start = index * chunkSize
    const end = Math.min(start + chunkSize, size) - 1
    const isNew = !counted.has(index)
    counted.add(index)
    const chunk = getBytes(
      (offset) => `/api/media?id=${id}&itag=${itag}&size=${size}&start=${start + offset}&end=${end}`,
      (count) => {
        progress.blocked = false
        if (isNew) progress.received += count
      },
      () => (progress.blocked = true),
    )
    // The reader reports the failure; this avoids a duplicate global error.
    chunk.catch(() => chunks.delete(index))
    return chunk
  }

  return new CustomSource({
    getSize: () => size,
    read: async (start, end) => {
      const first = Math.floor(start / chunkSize)
      const final = Math.floor((end - 1) / chunkSize)
      const needed = Array.from({ length: final - first + 1 }, (_, i) => load(first + i))
      for (let next = final + 1; next <= Math.min(final + CHUNKS_AHEAD, last); next++) void load(next)
      while (chunks.size > Math.max(CHUNKS_KEPT, needed.length)) chunks.delete(chunks.keys().next().value!)

      const bytes = new Uint8Array(end - start)
      for (let i = 0; i < needed.length; i++) {
        const base = (first + i) * chunkSize
        const chunk = await needed[i]!
        bytes.set(chunk.subarray(Math.max(start - base, 0), Math.min(end - base, chunkSize)), Math.max(base - start, 0))
      }
      return bytes
    },
  })
}

/** Lists the pieces of an HLS playlist, init segment first. */
export function parseSegments(playlist: string, base: string): string[] {
  // An encrypted stream is copy-protected, so it is refused.
  if (/#EXT-X-KEY:(?!METHOD=NONE)/.test(playlist)) throw new AppError('protected')
  const init = /#EXT-X-MAP:.*?URI="([^"]+)"/.exec(playlist)?.[1]
  const segments = playlist.split(/\r?\n/).filter((line) => line && !line.startsWith('#'))
  return [...(init ? [init] : []), ...segments].map((uri) => new URL(uri, base).href)
}

/** Downloads a SoundCloud stream straight from its CDN, without going through our server. */
export async function hlsSource(url: string, progress: Progress): Promise<BlobSource> {
  const urls = url.includes('.m3u8')
    ? parseSegments(new TextDecoder().decode(await getBytes(url, () => {})), url)
    : [url]
  if (!urls.length) throw new AppError('upstream')

  const parts = new Array<Uint8Array<ArrayBuffer>>(urls.length)
  // Segment sizes are unknown, so progress counts segments instead of bytes.
  progress.total += urls.length
  let next = 0
  const worker = async () => {
    for (let index = next++; index < urls.length; index = next++) {
      parts[index] = await getBytes(urls[index]!, () => {})
      progress.received++
    }
  }
  await Promise.all(Array.from({ length: Math.min(SEGMENTS_AT_ONCE, urls.length) }, worker))
  return new BlobSource(new Blob(parts))
}
