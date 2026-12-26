import { AppError } from '@/lib/errors'
import { route } from '@/server/http'
import { rank } from '@/server/match'
import { searchTracks } from '@/server/soundcloud'
import { resolveSpotify } from '@/server/spotify'
import { searchVideos } from '@/server/youtube'
import type { SearchHit } from '@/server/youtube/parse'
import type { Match } from '@/lib/types'

export const maxDuration = 60

const hitsOf = (search: PromiseSettledResult<SearchHit[]>): SearchHit[] => (search.status === 'fulfilled' ? search.value : [])

/** Finds a Spotify song on the platforms it can be downloaded from. */
export const GET = route(async (params) => {
  const id = params.get('id') ?? ''
  if (!/^[A-Za-z0-9]{22}$/.test(id)) throw new AppError('invalid_link')

  const { tracks } = await resolveSpotify('track', id)
  const { title, artist, duration, cover } = tracks[0]!
  const wanted = { title, artist, duration }
  const query = `${artist} ${title}`
  const [youtube, soundcloud] = await Promise.allSettled([searchVideos(query), searchTracks(query)])

  const match: Match = {
    candidates: [
      ...rank(wanted, hitsOf(youtube)).map((hit) => ({ source: 'youtube' as const, id: hit.id })),
      ...rank(wanted, hitsOf(soundcloud)).map((hit) => ({ source: 'soundcloud' as const, id: hit.id })),
    ],
    cover,
  }
  if (!match.candidates.length) {
    // A failed search does not mean that the song is missing.
    throw youtube.status === 'rejected' ? youtube.reason : new AppError('no_match')
  }
  return Response.json(match, { headers: { 'Cache-Control': 'public, s-maxage=86400' } })
})
