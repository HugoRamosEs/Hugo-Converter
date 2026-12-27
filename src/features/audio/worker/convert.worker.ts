import {
  ALL_FORMATS,
  canDecodeAudio,
  canEncodeAudio,
  Conversion,
  Input,
  type MetadataTags,
  Mp3OutputFormat,
  Mp4OutputFormat,
  Output,
  Quality,
  type Source as MediaSource,
} from 'mediabunny'
import { loadCover } from '../lib/cover-art.ts'
import { getJson } from '../lib/api.ts'
import { hlsSource, type Progress, rangedSource } from '../lib/sources.ts'
import { openSink } from '../lib/storage.ts'
import { AppError, type ErrorCode } from '../../../lib/errors.ts'
import { type Job, type JobMessage, pickAudio, pickVideo } from '../lib/jobs.ts'
import type { Match, Stream } from '../../../lib/types.ts'
import { crc32 } from '../../../lib/zip.ts'

const PROGRESS_INTERVAL_MS = 150
const MIME = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'video/mp4' }
// Errors tied to one candidate, where another version of the song may still work.
const TRY_NEXT = new Set<ErrorCode>(['not_found', 'age_restricted', 'blocked', 'live', 'protected', 'upstream'])

const post = (message: JobMessage): void => self.postMessage(message)

self.onmessage = async ({ data: job }: MessageEvent<Job>) => {
  const progress: Progress = { received: 0, total: 0, blocked: false }
  const timer = setInterval(() => post({ type: 'progress', ...progress }), PROGRESS_INTERVAL_MS)
  try {
    const file = await run(job, progress)
    post({ type: 'done', file, crc: job.checksum ? await crc32(file) : 0 })
  } catch (error) {
    console.error(error)
    post({ type: 'error', code: codeOf(error) })
  } finally {
    clearInterval(timer)
  }
}

function codeOf(error: unknown): ErrorCode {
  if (error instanceof AppError) return error.code
  return error instanceof DOMException && error.name === 'QuotaExceededError' ? 'storage' : 'upstream'
}

async function run(job: Job, progress: Progress): Promise<File> {
  const { track } = job
  if (track.source !== 'spotify') return convert(job, track.source, track.id, loadCover(track.cover), progress)

  const { candidates, cover } = await getJson<Match>('/api/match', { id: track.id }, () => (progress.blocked = true))
  const images = loadCover(cover ?? track.cover)
  let failure: unknown
  for (const { source, id } of candidates) {
    // After a long block, other YouTube videos would only wait again.
    if (source === 'youtube' && failure && codeOf(failure) === 'blocked') continue
    try {
      Object.assign(progress, { received: 0, total: 0, blocked: false })
      return await convert(job, source, id, images, progress)
    } catch (error) {
      failure = error
      if (!TRY_NEXT.has(codeOf(error))) break
    }
  }
  throw failure
}

async function convert(
  job: Job,
  source: string,
  id: string,
  images: ReturnType<typeof loadCover>,
  progress: Progress,
): Promise<File> {
  const stream = await getJson<Stream>('/api/stream', { source, id }, () => (progress.blocked = true))
  progress.blocked = false
  const sources = stream.type === 'hls' ? [await hlsSource(stream.url, progress)] : await pickSources(stream, job, progress)
  const inputs = sources.map((media) => new Input({ source: media, formats: ALL_FORMATS }))
  const sink = await openSink(job.folder)
  const output = new Output({ format: job.format === 'mp3' ? new Mp3OutputFormat() : new Mp4OutputFormat(), target: sink.target })

  try {
    if (job.format === 'mp3') await loadMp3Encoder()
    const audio = job.format === 'mp3' ? { codec: 'mp3' as const, quality: new Quality({ bitrate: job.bitrate * 1000 }) } : {}
    const conversions = await Promise.all(
      inputs.map((input) =>
        Conversion.init({ input, output, audio, tracks: 'primary', composable: true, showWarnings: false }),
      ),
    )
    // A discarded track means this browser cannot decode or encode it.
    if (conversions.some(({ discardedTracks }) => discardedTracks.length)) throw new AppError('codec')

    const tags: MetadataTags = { title: job.track.title, artist: job.track.artist, images: await images }
    output.setMetadataTags(tags)
    await output.start()
    await Promise.all(conversions.map((conversion) => conversion.execute()))
    await output.finalize()
    return await sink.toFile(MIME[job.format])
  } catch (error) {
    await output.cancel().catch(() => {})
    await sink.discard()
    throw error
  } finally {
    inputs.forEach((input) => input.dispose())
  }
}

// The encoder is large, so only MP3 downloads load it.
async function loadMp3Encoder(): Promise<void> {
  if (await canEncodeAudio('mp3')) return
  const { registerMp3Encoder } = await import('@mediabunny/mp3-encoder')
  registerMp3Encoder()
}

async function pickSources(
  { id, formats }: Extract<Stream, { type: 'ranged' }>,
  job: Job,
  progress: Progress,
): Promise<MediaSource[]> {
  const aac = pickAudio(formats, 'aac')
  const opus = pickAudio(formats, 'opus')
  if (job.format === 'mp3') {
    // Opus sounds better at the same bitrate, so it is the best MP3 origin.
    const audio = opus && (await canDecodeAudio('opus')) ? opus : aac
    if (!audio) throw new AppError('upstream')
    return [rangedSource(id, audio, progress)]
  }

  const audio = aac ?? opus
  if (job.format === 'm4a') {
    if (!audio) throw new AppError('upstream')
    return [rangedSource(id, audio, progress)]
  }
  const video = pickVideo(formats, job.height)
  if (!video) throw new AppError('upstream')
  // Some videos have no sound at all.
  return [video, ...(audio ? [audio] : [])].map((format) => rangedSource(id, format, progress))
}
