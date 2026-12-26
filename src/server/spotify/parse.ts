import type { Resolved, Track } from '../../lib/types.ts'

// The embed player never lists more tracks than this.
const EMBED_LIMIT = 100
const NEXT_DATA = /<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s

interface Entity {
  type: string
  id: string
  title: string
  duration: number
  artists?: { name: string }[]
  trackList?: { uri: string; title: string; subtitle: string; duration: number; entityType: string }[]
  visualIdentity?: { image?: { url: string; maxHeight: number }[] }
}

export function parseEmbed(html: string): Resolved | null {
  const json = NEXT_DATA.exec(html)?.[1]
  const entity: Entity | undefined = json && JSON.parse(json).props?.pageProps?.state?.data?.entity
  if (!entity) return null

  const images = entity.visualIdentity?.image ?? []
  const largest = images.toSorted((a, b) => b.maxHeight - a.maxHeight)[0]
  const cover = largest && `https://i.scdn.co/image/${largest.url.split('/').pop()}`
  const toTrack = (id: string, title: string, artist: string, milliseconds: number, image?: string): Track => ({
    id,
    source: 'spotify',
    title,
    artist: artist.replaceAll('\u00a0', ' '),
    duration: Math.round(milliseconds / 1000),
    url: `https://open.spotify.com/track/${id}`,
    cover: image,
  })

  if (entity.type === 'track') {
    const artists = entity.artists?.map(({ name }) => name).join(', ') ?? ''
    const track = toTrack(entity.id, entity.title, artists, entity.duration, cover)
    return { source: 'spotify', kind: 'track', title: entity.title, tracks: [track] }
  }

  const list = (entity.trackList ?? []).filter(({ entityType }) => entityType === 'track')
  if (!list.length) return null
  // Every album track shares the cover; playlist tracks do not.
  const shared = entity.type === 'album' ? cover : undefined
  return {
    source: 'spotify',
    kind: entity.type === 'album' ? 'album' : 'playlist',
    title: entity.title,
    tracks: list.map(({ uri, title, subtitle, duration }) => toTrack(uri.split(':').pop()!, title, subtitle, duration, shared)),
    truncated: (entity.trackList?.length ?? 0) >= EMBED_LIMIT,
  }
}
