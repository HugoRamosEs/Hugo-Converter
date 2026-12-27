export type Link =
  | { source: 'youtube'; kind: 'track'; id: string; playlistId?: string }
  | { source: 'youtube'; kind: 'playlist'; id: string }
  | { source: 'soundcloud'; url: string }
  | { source: 'spotify'; kind: 'track' | 'playlist' | 'album'; id: string }

export const VIDEO_ID = /^[\w-]{11}$/
const PLAYLIST_ID = /^[\w-]{12,64}$/
const SPOTIFY_PATH = /^\/(?:intl-[\w-]+\/)?(?:embed\/)?(track|playlist|album)\/([A-Za-z0-9]{22})/
const SOUNDCLOUD_HOSTS = new Set(['soundcloud.com', 'm.soundcloud.com', 'on.soundcloud.com'])

// Mixes ("RD…") are generated per visitor and private lists need a login.
const isPublicPlaylist = (id: string | null): id is string => !!id && PLAYLIST_ID.test(id) && !/^(RD|WL|LL)/.test(id)

/** Reads a pasted link. Returns null when it is not from a supported platform. */
export function parseLink(input: string): Link | null {
  const text = input.trim()
  const url = URL.parse(/^https?:\/\//i.test(text) ? text : `https://${text}`)
  if (!url) return null
  const host = url.hostname.replace(/^www\./, '')

  if (host === 'youtu.be' || /^(?:(?:m|music)\.)?youtube(?:-nocookie)?\.com$/.test(host)) return parseYouTube(url, host)
  if (SOUNDCLOUD_HOSTS.has(host) && url.pathname.length > 1) {
    const target = host === 'm.soundcloud.com' ? 'soundcloud.com' : host
    return { source: 'soundcloud', url: `https://${target}${url.pathname}` }
  }
  if (host === 'open.spotify.com') {
    const [, kind, id] = SPOTIFY_PATH.exec(url.pathname) ?? []
    return id ? { source: 'spotify', kind: kind as 'track' | 'playlist' | 'album', id } : null
  }
  return null
}

function parseYouTube(url: URL, host: string): Link | null {
  const list = url.searchParams.get('list')
  const id = readVideoId(url, host)

  if (id && VIDEO_ID.test(id)) {
    return { source: 'youtube', kind: 'track', id, ...(isPublicPlaylist(list) && { playlistId: list }) }
  }
  return isPublicPlaylist(list) ? { source: 'youtube', kind: 'playlist', id: list } : null
}

function readVideoId(url: URL, host: string): string | null {
  const [first = '', second = ''] = url.pathname.split('/').filter(Boolean)
  if (host === 'youtu.be') return first
  return /^(shorts|embed|live|v)$/.test(first) ? second : url.searchParams.get('v')
}

/** Finds the first link inside free text, as sent by mobile share menus. */
export const extractLink = (text: string): string => /https?:\/\/\S+/.exec(text)?.[0] ?? text.trim()
