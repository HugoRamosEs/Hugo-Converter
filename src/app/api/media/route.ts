import { AppError } from '@/lib/errors'
import { MAX_CHUNK } from '@/lib/chunks'
import { VIDEO_ID } from '@/lib/links'
import { route } from '@/server/http'
import { fetchRange } from '@/server/youtube'

export const maxDuration = 300

/** Relays one chunk of a YouTube file. It takes ids, never URLs, so it cannot be used as an open proxy. */
export const GET = route(async (params, req) => {
  const id = params.get('id') ?? ''
  const [itag, size, start, end] = ['itag', 'size', 'start', 'end'].map((key) => Number(params.get(key) ?? Number.NaN)) as [
    number,
    number,
    number,
    number,
  ]
  const valid = [itag, size, start, end].every((value) => Number.isSafeInteger(value) && value >= 0)
  if (!VIDEO_ID.test(id) || !valid || start > end || end >= size || end - start >= MAX_CHUNK) {
    throw new AppError('invalid_link')
  }

  const upstream = await fetchRange(id, itag, size, start, end, req.signal)
  return new Response(upstream.body, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(end - start + 1),
      'Cache-Control': 'no-store',
    },
  })
})
