export const TOOLS = ['audio', 'images', 'documents'] as const
export type Tool = (typeof TOOLS)[number]

export type Source = 'youtube' | 'soundcloud' | 'spotify'

export interface Track {
  id: string
  source: Source
  title: string
  artist: string
  /** Length in seconds, 0 when unknown. */
  duration: number
  url: string
  cover?: string
  /** Video heights on offer, only known for single YouTube videos. */
  heights?: number[]
  unavailable?: boolean
}

export interface Resolved {
  source: Source
  kind: 'track' | 'playlist' | 'album'
  title: string
  tracks: Track[]
  /** True when the platform exposes only part of the playlist. */
  truncated?: boolean
  /** Set when a single video link also belongs to a playlist. */
  playlistUrl?: string
}

export type VideoCodec = 'avc' | 'av1' | 'vp9'
export type AudioCodec = 'aac' | 'opus'

export interface MediaFormat {
  itag: number
  size: number
  bitrate: number
  codec: VideoCodec | AudioCodec
  /** Present on video formats only. */
  height?: number
  fps?: number
}

export type Stream = { type: 'ranged'; id: string; formats: MediaFormat[] } | { type: 'hls'; url: string }

export interface Match {
  candidates: { source: 'youtube' | 'soundcloud'; id: string }[]
  cover?: string
}
