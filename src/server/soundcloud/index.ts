import 'server-only'
import { AppError } from '../../lib/errors.ts'
import { parseLink } from '../../lib/links.ts'
import type { Resolved, Track } from '../../lib/types.ts'
import { request } from '../http.ts'
import { TtlCache } from '../ttl-cache.ts'
import type { SearchHit } from '../youtube/parse.ts'

const API = 'https://api-v2.soundcloud.com'
const TRACKS_PER_REQUEST = 50

interface Transcoding {
  url: string
  preset: string
  snipped: boolean
  format: { protocol: string }
}

interface RawTrack {
  kind: 'track'
  id: number
  title?: string
  duration: number
  full_duration?: number
  permalink_url: string
  artwork_url?: string | null
  policy?: string
  track_authorization: string
  user?: { username: string; avatar_url?: string }
  publisher_metadata?: { artist?: string } | null
  media?: { transcodings: Transcoding[] }
}

interface RawPlaylist {
  kind: 'playlist'
  title: string
  tracks: RawTrack[]
}

const clientIds = new TtlCache<string>(60 * 60_000)

/** SoundCloud's public web key, read from its own site scripts. */
const getClientId = (): Promise<string> =>
  clientIds.get('id', async () => {
    const html = await (await request('https://soundcloud.com/discover')).text()
    const scripts = [...html.matchAll(/src="(https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js)"/g)].map(([, url]) => url!)
    for (const url of scripts.reverse()) {
      const id = /client_id[:=]"?(\w{32})"/.exec(await (await request(url)).text())?.[1]
      if (id) return id
    }
    throw new AppError('upstream', { cause: 'SoundCloud client_id not found' })
  })

async function api<T>(url: string, params: Record<string, string> = {}): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const target = new URL(url, API)
    for (const [key, value] of Object.entries(params)) target.searchParams.set(key, value)
    target.searchParams.set('client_id', await getClientId())
    const response = await request(target)
    if (response.ok) return (await response.json()) as T
    // The key rotates now and then: fetch a new one and retry once.
    if ((response.status === 401 || response.status === 403) && attempt === 0) clientIds.delete('id')
    else throw new AppError(response.status === 404 ? 'not_found' : 'upstream', { cause: response.status })
  }
}

const playable = (track: RawTrack): Transcoding[] =>
  (track.media?.transcodings ?? []).filter(
    ({ snipped, format }) => !snipped && (format.protocol === 'hls' || format.protocol === 'progressive'),
  )

function toTrack(raw: RawTrack): Track {
  const cover = raw.artwork_url ?? raw.user?.avatar_url
  return {
    id: String(raw.id),
    source: 'soundcloud',
    title: raw.title ?? '',
    artist: raw.publisher_metadata?.artist || raw.user?.username || '',
    duration: Math.round((raw.full_duration ?? raw.duration) / 1000),
    url: raw.permalink_url,
    cover: cover?.replace('-large.', '-t500x500.'),
    unavailable: raw.policy === 'BLOCK' || playable(raw).length === 0,
  }
}

/** Playlists carry full data for a few tracks only; this loads the rest. */
async function completeTracks(tracks: RawTrack[]): Promise<RawTrack[]> {
  const missing = tracks.filter(({ title }) => !title).map(({ id }) => id)
  const batches = Array.from({ length: Math.ceil(missing.length / TRACKS_PER_REQUEST) }, (_, index) =>
    missing.slice(index * TRACKS_PER_REQUEST, (index + 1) * TRACKS_PER_REQUEST),
  )
  const loaded = await Promise.all(batches.map((ids) => api<RawTrack[]>('/tracks', { ids: ids.join() })))
  const byId = new Map([...tracks.filter(({ title }) => title), ...loaded.flat()].map((track) => [track.id, track]))
  return tracks.flatMap(({ id }) => byId.get(id) ?? [])
}

/** Expands "on.soundcloud.com" short links, staying inside SoundCloud. */
async function expand(url: string): Promise<string> {
  if (!url.startsWith('https://on.soundcloud.com/')) return url
  const response = await request(url, { redirect: 'manual' })
  const target = parseLink(response.headers.get('location') ?? '')
  if (target?.source !== 'soundcloud') throw new AppError('not_found')
  return target.url
}

export async function resolveSoundCloud(url: string): Promise<Resolved> {
  const data = await api<RawTrack | RawPlaylist | { kind: 'user' }>('/resolve', { url: await expand(url) })
  if (data.kind === 'track') {
    const track = toTrack(data)
    return { source: 'soundcloud', kind: 'track', title: track.title, tracks: [track] }
  }
  if (data.kind !== 'playlist') throw new AppError('invalid_link')
  const tracks = (await completeTracks(data.tracks)).map(toTrack)
  if (!tracks.length) throw new AppError('not_found')
  return { source: 'soundcloud', kind: 'playlist', title: data.title, tracks }
}

/** Returns a short-lived link the browser can download by itself. */
export async function getStreamUrl(id: string): Promise<string> {
  const track = await api<RawTrack>(`/tracks/${id}`)
  // Best first: 160 kbps AAC, then any other format that still works.
  const options = playable(track).sort((a, b) => Number(b.preset === 'aac_160k') - Number(a.preset === 'aac_160k'))
  for (const { url } of options) {
    const link = await api<{ url?: string }>(url, { track_authorization: track.track_authorization }).catch(() => null)
    if (link?.url) return link.url
  }
  throw new AppError('protected')
}

export async function searchTracks(query: string): Promise<SearchHit[]> {
  const { collection } = await api<{ collection: RawTrack[] }>('/search/tracks', { q: query, limit: '10' })
  return collection.map(toTrack).filter(({ unavailable }) => !unavailable)
}
