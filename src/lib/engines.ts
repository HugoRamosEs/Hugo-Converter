import { AppError } from './errors.ts'

const CACHE = 'engines'

/** Address of a file prepared by scripts/engines.mjs. */
export const engineUrl = (name: string): string => new URL(`${process.env.NEXT_PUBLIC_ENGINES}/${name}`, location.origin).href

/** File that is kept on the device. `size` is what it takes once decompressed. */
export interface EngineFile {
  url: string
  size: number
}

/**
 * Downloads the files that are missing, telling the progress from 0 to 1.
 * They have their own cache, because some browsers do not cache files this large.
 */
export async function getEngineFiles(files: EngineFile[], onProgress: (progress: number) => void): Promise<Blob[]> {
  const cache = await caches.open(CACHE).catch(() => undefined)
  const saved = await Promise.all(files.map(async ({ url }) => cache?.match(url)))
  const total = files.reduce((sum, { size }, index) => sum + (saved[index] ? 0 : size), 0)
  let received = 0
  const onReceived = (bytes: number) => {
    received += bytes
    onProgress(Math.min(received / total, 1))
  }
  return Promise.all(
    files.map(async ({ url }, index) => {
      const known = saved[index]
      if (known) return known.blob()
      const file = await download(url, onReceived)
      // Without space to keep it, the file still works this time.
      if (cache) await save(cache, url, file).catch(() => {})
      return file
    }),
  )
}

async function download(url: string, onReceived: (bytes: number) => void): Promise<Blob> {
  try {
    const response = await fetch(url)
    if (!response.ok || !response.body) throw new Error(`${url}: status ${response.status}`)
    const reader = response.body.getReader()
    const parts: Uint8Array<ArrayBuffer>[] = []
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      parts.push(part.value)
      onReceived(part.value.length)
    }
    return new Blob(parts, { type: response.headers.get('content-type') ?? '' })
  } catch (error) {
    throw new AppError('network', { cause: error })
  }
}

async function save(cache: Cache, url: string, file: Blob): Promise<void> {
  // Files of older versions are not used again.
  const old = (await cache.keys()).filter((request) => !request.url.startsWith(engineUrl('')))
  await Promise.all(old.map((request) => cache.delete(request)))
  await cache.put(url, new Response(file))
}
