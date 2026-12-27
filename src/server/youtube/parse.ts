import { parseClock } from '../../lib/format.ts'
import type { Track } from '../../lib/types.ts'

type Json = Record<string, unknown>

export interface SearchHit {
  id: string
  title: string
  artist: string
  duration: number
}

/** Collects every value stored under a key, at any depth. */
export function collect<T>(node: unknown, key: string, found: T[] = []): T[] {
  if (node && typeof node === 'object') {
    if (key in node) found.push((node as Json)[key] as T)
    for (const child of Object.values(node)) collect(child, key, found)
  }
  return found
}

interface Lockup {
  contentId?: string
  contentType?: string
  contentImage?: unknown
  metadata?: {
    lockupMetadataViewModel?: {
      title?: { content?: string }
      metadata?: {
        contentMetadataViewModel?: { metadataRows?: { metadataParts?: { text?: { content?: string } }[] }[] }
      }
    }
  }
}

/** Reads one page of a playlist and the token of the next one. */
export function parsePlaylistPage(data: unknown): { title: string; tracks: Track[]; next?: string } {
  const [header] = collect<{ title?: string }>(data, 'playlistMetadataRenderer')
  const tracks = collect<Lockup>(data, 'lockupViewModel').flatMap((lockup): Track[] => {
    const meta = lockup.metadata?.lockupMetadataViewModel
    const id = lockup.contentId
    if (!id || !meta?.title?.content || lockup.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO') return []
    const badge = collect<{ text?: string }>(lockup.contentImage, 'thumbnailBadgeViewModel').find(({ text }) => parseClock(text))
    const author = meta.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text?.content ?? ''
    return [
      {
        id,
        source: 'youtube',
        title: meta.title.content,
        artist: author.replace(/ - Topic$/, ''),
        duration: parseClock(badge?.text),
        url: `https://www.youtube.com/watch?v=${id}`,
        cover: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      },
    ]
  })
  const next = collect<{ token?: string }>(data, 'continuationCommand').find(({ token }) => token)?.token
  return { title: header?.title ?? '', tracks, next }
}

interface VideoRenderer {
  videoId?: string
  title?: { runs?: { text: string }[] }
  lengthText?: { simpleText?: string }
  ownerText?: { runs?: { text: string }[] }
}

export const parseSearch = (data: unknown): SearchHit[] =>
  collect<VideoRenderer>(data, 'videoRenderer').flatMap(({ videoId, title, lengthText, ownerText }) => {
    const duration = parseClock(lengthText?.simpleText)
    if (!videoId || !duration) return []
    return { id: videoId, title: title?.runs?.[0]?.text ?? '', artist: ownerText?.runs?.[0]?.text ?? '', duration }
  })

/** Same file on the second server that YouTube names in the "mn" and "fvip" fields of each link. */
export function backupUrl(link: string): string | null {
  const url = new URL(link)
  const server = url.searchParams.get('mn')?.split(',')[1]
  const number = url.searchParams.get('fvip')
  if (!server || !number || !/^sn-[\w-]+$/.test(server) || !/^\d+$/.test(number)) return null
  url.hostname = `rr${number}---${server}.googlevideo.com`
  return url.href
}
