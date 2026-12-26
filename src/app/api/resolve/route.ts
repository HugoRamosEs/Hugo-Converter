import { AppError } from '@/lib/errors'
import { parseLink } from '@/lib/links'
import { route } from '@/server/http'
import { resolveSoundCloud } from '@/server/soundcloud'
import { resolveSpotify } from '@/server/spotify'
import { getPlaylist, getVideo } from '@/server/youtube'
import type { Resolved } from '@/lib/types'

export const maxDuration = 60

async function resolve(url: string): Promise<Resolved> {
  const link = parseLink(url)
  if (!link) throw new AppError('invalid_link')
  if (link.source === 'soundcloud') return resolveSoundCloud(link.url)
  if (link.source === 'spotify') return resolveSpotify(link.kind, link.id)
  if (link.kind === 'playlist') return getPlaylist(link.id)

  const { track } = await getVideo(link.id)
  return {
    source: 'youtube',
    kind: 'track',
    title: track.title,
    tracks: [track],
    ...(link.playlistId && { playlistUrl: `https://www.youtube.com/playlist?list=${link.playlistId}` }),
  }
}

/** Describes what a pasted link contains, listing each track once. */
export const GET = route(async (params) => {
  const resolved = await resolve(params.get('url') ?? '')
  const tracks = [...new Map(resolved.tracks.map((track) => [track.id, track])).values()]
  return Response.json({ ...resolved, tracks } satisfies Resolved, {
    // The CDN answers repeated links, which is faster and asks the platforms less.
    headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600' },
  })
})
