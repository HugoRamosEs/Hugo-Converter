import type { ErrorCode } from '../../../lib/errors.ts'
import type { MediaFormat, Track } from '../../../lib/types.ts'

export const FORMATS = ['mp3', 'm4a', 'mp4'] as const
export type OutputFormat = (typeof FORMATS)[number]

export interface Settings {
  format: OutputFormat
  /** MP3 bitrate in kbps. */
  bitrate: number
  /** Highest video height wanted. */
  height: number
}

export interface Job extends Settings {
  track: Track
  /** Private storage folder of this tab. */
  folder: string
  /** The checksum is only needed when the file goes into a ZIP. */
  checksum: boolean
}

export type JobMessage =
  | { type: 'progress'; received: number; total: number; blocked: boolean }
  | { type: 'done'; file: File; crc: number }
  | { type: 'error'; code: ErrorCode }

export const BITRATES = [320, 256, 192, 128]
export const HEIGHTS = [2160, 1440, 1080, 720, 480, 360]
export const DEFAULT_SETTINGS: Settings = { format: 'mp3', bitrate: 320, height: 1080 }

// H.264 plays everywhere, so it wins when the resolution is the same.
const CODEC_ORDER: MediaFormat['codec'][] = ['avc', 'av1', 'vp9']

/** Best video up to the wanted height, or the smallest one if all are bigger. */
export function pickVideo(formats: MediaFormat[], height: number): MediaFormat | undefined {
  const videos = formats.filter((format) => format.height)
  const fitting = videos.filter((format) => format.height! <= height)
  const target = fitting.length
    ? Math.max(...fitting.map((format) => format.height!))
    : Math.min(...videos.map((format) => format.height!))
  return videos
    .filter((format) => format.height === target)
    .sort((a, b) => CODEC_ORDER.indexOf(a.codec) - CODEC_ORDER.indexOf(b.codec) || b.bitrate - a.bitrate)[0]
}

/** Best audio of one codec. */
export const pickAudio = (formats: MediaFormat[], codec: 'aac' | 'opus'): MediaFormat | undefined =>
  formats.filter((format) => format.codec === codec).sort((a, b) => b.bitrate - a.bitrate)[0]
