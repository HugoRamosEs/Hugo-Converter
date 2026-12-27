import { AppError } from '@/lib/errors'
import { VIDEO_ID } from '@/lib/links'
import { route } from '@/server/http'
import { getStreamUrl } from '@/server/soundcloud'
import { getVideo } from '@/server/youtube'
import type { Stream } from '@/lib/types'

export const maxDuration = 60

/** Lists how a track can be downloaded. */
export const GET = route(async (params) => {
  const id = params.get('id') ?? ''
  let stream: Stream

  if (params.get('source') === 'youtube' && VIDEO_ID.test(id)) {
    const { formats } = await getVideo(id)
    stream = { type: 'ranged', id, formats: formats.map(({ url: _private, ...format }) => format) }
  } else if (params.get('source') === 'soundcloud' && /^\d{1,20}$/.test(id)) {
    stream = { type: 'hls', url: await getStreamUrl(id) }
  } else {
    throw new AppError('invalid_link')
  }
  return Response.json(stream, { headers: { 'Cache-Control': 'no-store' } })
})
