import 'server-only'
import { setTimeout } from 'node:timers/promises'
import { AppError, type ErrorCode } from '../../lib/errors.ts'
import type { MediaFormat, Resolved, Track } from '../../lib/types.ts'
import { request, requestJson, requestStream } from '../http.ts'
import { TtlCache } from '../ttl-cache.ts'
import { backupUrl, parsePlaylistPage, parseSearch, type SearchHit } from './parse.ts'
import { viaRelay } from './relay.ts'

interface Client {
  userAgent: string
  context: Record<string, string>
}

// These clients return direct links without tokens. If YouTube changes them, copy
// the new values from yt-dlp: yt_dlp/extractor/youtube/_base.py
const PLAYER_CLIENTS: Client[] = [
  {
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
    context: {
      clientName: 'VISIONOS',
      clientVersion: '1.02',
      deviceMake: 'Apple',
      deviceModel: 'RealityDevice17,1',
      osName: 'visionOS',
      osVersion: '26.5.23O471',
    },
  },
  {
    userAgent: 'com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
    context: {
      clientName: 'IOS_PRODUCER',
      clientVersion: '0.147.945',
      deviceMake: 'Apple',
      deviceModel: 'iPhone16,2',
      osName: 'iPhone',
      osVersion: '18.3.2.22D82',
    },
  },
]
const WEB: Client = { userAgent: 'Mozilla/5.0', context: { clientName: 'WEB', clientVersion: '2.20260708.00.00' } }

// Blocks are random and short, so waiting between tries works much better than insisting.
const RETRY_DELAYS_MS = [0, 700, 1800]
// Statuses YouTube uses when it receives too many requests.
const REFUSED = new Set<unknown>([403, 429])
const MAX_PLAYLIST_TRACKS = 1000
const ONLY_VIDEOS = 'EgIQAQ=='

interface RawFormat {
  itag: number
  url?: string
  mimeType: string
  bitrate: number
  contentLength?: string
  height?: number
  width?: number
  fps?: number
  isDrc?: boolean
  audioTrack?: { audioIsDefault?: boolean }
}

interface PlayerResponse {
  playabilityStatus?: { status: string; reason?: string }
  videoDetails?: { title: string; author: string; lengthSeconds: string; isLive?: boolean }
  streamingData?: { adaptiveFormats?: RawFormat[] }
}

interface DirectFormat extends MediaFormat {
  url: string
}

interface Video {
  track: Track
  formats: DirectFormat[]
  userAgent: string
  /** Visitor id its links belong to. */
  visitor: Promise<string>
}

const videos = new TtlCache<Video>(60 * 60_000)
const visitors = new TtlCache<string>(6 * 60 * 60_000)

/** Every request goes the same way, because YouTube ties each link to the address that asked for it. */
const send: typeof request = async (url, init) => (await viaRelay(url, init)) ?? request(url, init)

function innertube<T>(endpoint: string, client: Client, body: object, visitorData?: string): Promise<T> {
  const init = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': client.userAgent },
    body: JSON.stringify({ context: { client: { ...client.context, hl: 'en', visitorData } }, ...body }),
  }
  return requestJson<T>(`https://www.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, init, send).catch((error: AppError) => {
    throw REFUSED.has(error.cause) ? new AppError('blocked', { cause: error.cause }) : error
  })
}

/** Anonymous visitor id. Without one, YouTube blocks most server requests. */
const getVisitor = (): Promise<string> =>
  visitors.get('visitor', async () => {
    const data = await innertube<{ responseContext: { visitorData: string } }>('visitor_id', WEB, {})
    return data.responseContext.visitorData
  })

export const coverOf = (id: string): string => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
export const videoUrl = (id: string): string => `https://www.youtube.com/watch?v=${id}`

function codecOf(mimeType: string): MediaFormat['codec'] | null {
  if (mimeType.includes('avc1')) return 'avc'
  if (mimeType.includes('av01')) return 'av1'
  if (mimeType.includes('vp9') || mimeType.includes('vp09')) return 'vp9'
  if (mimeType.includes('mp4a.40.2')) return 'aac'
  return mimeType.includes('opus') ? 'opus' : null
}

function toFormats(raw: RawFormat[]): DirectFormat[] {
  const formats = new Map<number, DirectFormat>()
  for (const format of raw) {
    const codec = codecOf(format.mimeType)
    const size = Number(format.contentLength)
    // Skip dubbed tracks and volume-compressed copies of the same audio.
    if (!codec || !format.url || !size || format.isDrc || format.audioTrack?.audioIsDefault === false) continue
    if (formats.has(format.itag)) continue
    formats.set(format.itag, {
      itag: format.itag,
      url: format.url,
      size,
      codec,
      bitrate: format.bitrate,
      // The short side is what people call "1080p", also for vertical videos.
      ...(format.height && { height: Math.min(format.height, format.width ?? format.height), fps: format.fps }),
    })
  }
  return [...formats.values()]
}

/** Explains why YouTube refused to play a video. */
function refusalOf(status = '', reason = ''): ErrorCode {
  if (status !== 'LOGIN_REQUIRED') return 'not_found'
  if (/bot/i.test(reason)) return 'blocked'
  return /edad|age/i.test(reason) ? 'age_restricted' : 'not_found'
}

/** Asks for a video as one client. Returns the reason when YouTube refuses. */
async function askPlayer(client: Client, id: string, visitor: Promise<string>): Promise<Video | ErrorCode> {
  const data = await innertube<PlayerResponse>('player', client, { videoId: id, contentCheckOk: true, racyCheckOk: true }, await visitor)
  const { status, reason } = data.playabilityStatus ?? {}
  const details = data.videoDetails
  if (status === 'LIVE_STREAM_OFFLINE') throw new AppError('live')
  if (status === 'OK' && details) {
    if (details.isLive) throw new AppError('live')
    const formats = toFormats(data.streamingData?.adaptiveFormats ?? [])
    if (formats.length) return { formats, userAgent: client.userAgent, visitor, track: toTrack(id, details, formats) }
  }
  return refusalOf(status, reason)
}

async function loadVideo(id: string): Promise<Video> {
  let failure: ErrorCode = 'blocked'

  for (const delay of RETRY_DELAYS_MS) {
    if (delay) await setTimeout(delay)
    const visitor = getVisitor()
    for (const client of PLAYER_CLIENTS) {
      const answer = await askPlayer(client, id, visitor)
      if (typeof answer !== 'string') return answer
      failure = answer
    }
    if (failure !== 'blocked') break
    visitors.delete('visitor', visitor)
  }
  throw new AppError(failure)
}

function toTrack(id: string, details: NonNullable<PlayerResponse['videoDetails']>, formats: DirectFormat[]): Track {
  const heights = new Set(formats.flatMap(({ height }) => height ?? []))
  return {
    id,
    source: 'youtube',
    title: details.title,
    artist: details.author.replace(/ - Topic$/, ''),
    duration: Number(details.lengthSeconds),
    url: videoUrl(id),
    cover: coverOf(id),
    heights: [...heights].sort((a, b) => b - a),
  }
}

export const getVideo = (id: string): Promise<Video> => videos.get(id, () => loadVideo(id))

const LINK_ATTEMPTS = 4

/** Asks the main server for a byte range and then the backup one. Null when both fail. */
async function requestRange(link: string, headers: HeadersInit, signal: AbortSignal): Promise<Response | null> {
  for (const url of [link, backupUrl(link)]) {
    const response = url && (await requestStream(url, headers, signal, send).catch(() => null))
    if (response && response.status === 206) return response
    if (response) await response.body?.cancel()
    if (signal.aborted) throw new AppError('network')
  }
  return null
}

/** Streams one byte range, trying again with a fresh visitor and link when both servers fail. */
export async function fetchRange(id: string, itag: number, size: number, start: number, end: number, signal: AbortSignal) {
  for (let attempt = 0; attempt < LINK_ATTEMPTS; attempt++) {
    const pending = getVideo(id)
    const video = await pending
    const format = video.formats.find((candidate) => candidate.itag === itag && candidate.size === size)
    if (format) {
      const headers = { Range: `bytes=${start}-${end}`, 'User-Agent': video.userAgent }
      const response = await requestRange(format.url, headers, signal)
      if (response) return response
      // YouTube refuses many links of about one in four visitors, so this one is not used again.
      visitors.delete('visitor', video.visitor)
    }
    // Other chunks may have renewed it already, so only the failed link is dropped.
    videos.delete(id, pending)
  }
  throw new AppError('upstream')
}

export async function getPlaylist(id: string): Promise<Resolved> {
  const tracks = new Map<string, Track>()
  let page = parsePlaylistPage(await innertube('browse', WEB, { browseId: `VL${id}` }))
  const title = page.title
  page.tracks.forEach((track) => tracks.set(track.id, track))

  while (page.next && tracks.size < MAX_PLAYLIST_TRACKS) {
    const before = tracks.size
    page = parsePlaylistPage(await innertube('browse', WEB, { continuation: page.next }))
    page.tracks.forEach((track) => tracks.set(track.id, track))
    if (tracks.size === before) break
  }

  if (!tracks.size) throw new AppError('not_found')
  return {
    source: 'youtube',
    kind: 'playlist',
    title,
    tracks: [...tracks.values()],
    truncated: tracks.size >= MAX_PLAYLIST_TRACKS,
  }
}

export const searchVideos = async (query: string): Promise<SearchHit[]> =>
  parseSearch(await innertube('search', WEB, { query, params: ONLY_VIDEOS }))
