import { AppError, isErrorCode } from '../../../lib/errors.ts'

const RETRIES = 3
const STALL_MS = 20_000
const OFFLINE_WAIT_MS = 60_000
// Blocks last seconds. With the server's own tries, these waits add up to about two minutes.
const BLOCKED_DELAYS_MS = [2000, 4000, 6000, 8000, 10_000, 12_000, 15_000, 15_000, 15_000]

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function errorOf(response: Response): Promise<AppError> {
  const { error } = (await response.json().catch(() => ({}))) as { error?: unknown }
  return new AppError(isErrorCode(error) ? error : 'upstream')
}

const isBlocked = (error: unknown): boolean => error instanceof AppError && error.code === 'blocked'

/** Repeats a request while YouTube blocks it, reporting every block. */
async function outlastBlocks<T>(request: () => Promise<T>, onBlocked?: () => void, signal?: AbortSignal): Promise<T> {
  for (const delay of BLOCKED_DELAYS_MS) {
    try {
      return await request()
    } catch (error) {
      if (!isBlocked(error)) throw error
    }
    onBlocked?.()
    await wait(delay)
    signal?.throwIfAborted()
  }
  return request()
}

export function getJson<T>(path: string, params: Record<string, string>, onBlocked?: () => void, signal?: AbortSignal): Promise<T> {
  const request = async () => {
    const response = await fetch(`${path}?${new URLSearchParams(params)}`, { signal }).catch((error: unknown) => {
      if (signal?.aborted) throw error
      throw new AppError('network', { cause: error })
    })
    if (!response.ok) throw await errorOf(response)
    return (await response.json()) as T
  }
  return outlastBlocks(request, onBlocked, signal)
}

// Phones drop the connection now and then, so an offline device waits before trying again.
const backOnline = () =>
  navigator.onLine !== false
    ? Promise.resolve()
    : Promise.race([wait(OFFLINE_WAIT_MS), new Promise((resolve) => self.addEventListener('online', resolve, { once: true }))])

const asAppError = (error: unknown): AppError => (error instanceof AppError ? error : new AppError('network', { cause: error }))

/** Reads one response part by part. It fails when nothing arrives for a while or the end is missing. */
async function readParts(url: string, onPart: (part: Uint8Array<ArrayBuffer>) => void): Promise<void> {
  const stalled = new AbortController()
  let timer = setTimeout(() => stalled.abort(), STALL_MS)
  let received = 0
  try {
    const response = await fetch(url, { signal: stalled.signal })
    if (!response.ok) throw await errorOf(response)
    const reader = response.body!.getReader()
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      clearTimeout(timer)
      timer = setTimeout(() => stalled.abort(), STALL_MS)
      received += part.value.length
      onPart(part.value)
    }
    const expected = Number(response.headers.get('content-length'))
    if (expected && !response.headers.has('content-encoding') && received < expected) throw new AppError('network')
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Downloads bytes, trying again after a failure or a stalled connection.
 * A link given as a function continues from the last byte instead of starting over.
 */
export async function getBytes(
  link: string | ((offset: number) => string),
  onBytes: (count: number) => void,
  onBlocked?: () => void,
): Promise<Uint8Array<ArrayBuffer>> {
  let parts: Uint8Array<ArrayBuffer>[] = []
  let received = 0
  let failures = 0
  const keep = (part: Uint8Array<ArrayBuffer>) => {
    parts.push(part)
    received += part.length
    onBytes(part.length)
  }

  for (;;) {
    const start = received
    try {
      await outlastBlocks(() => readParts(typeof link === 'string' ? link : link(start), keep), onBlocked)
      return concat(parts, received)
    } catch (error) {
      failures++
      if (typeof link === 'string') {
        onBytes(-received)
        parts = []
        received = 0
      } else if (received > start) {
        failures = 0
      }
      if (failures === RETRIES || isBlocked(error)) throw asAppError(error)
      await wait(500 * 2 ** failures)
      await backOnline()
    }
  }
}

function concat(parts: Uint8Array<ArrayBuffer>[], size: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const part of parts) {
    bytes.set(part, offset)
    offset += part.length
  }
  return bytes
}
