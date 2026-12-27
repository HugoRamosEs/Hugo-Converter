import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseSegments } from '../src/features/converter/lib/sources.ts'
import { pickAudio, pickVideo } from '../src/features/converter/lib/jobs.ts'
import type { MediaFormat } from '../src/lib/types.ts'

const format = (itag: number, codec: MediaFormat['codec'], bitrate: number, height?: number): MediaFormat => ({
  itag,
  codec,
  bitrate,
  height,
  size: 1,
})
const formats = [
  format(313, 'vp9', 18, 2160),
  format(401, 'av1', 9, 2160),
  format(248, 'vp9', 4, 1080),
  format(137, 'avc', 5, 1080),
  format(136, 'avc', 2, 720),
  format(140, 'aac', 130),
  format(251, 'opus', 140),
  format(139, 'aac', 50),
]

test('picks the best video that fits, preferring H.264', () => {
  assert.equal(pickVideo(formats, 1080)?.itag, 137)
  assert.equal(pickVideo(formats, 2160)?.itag, 401)
  assert.equal(pickVideo(formats, 1440)?.itag, 137)
})

test('falls back to the smallest video when all are bigger', () => {
  assert.equal(pickVideo(formats, 360)?.itag, 136)
  assert.equal(pickVideo([format(140, 'aac', 130)], 1080), undefined)
})

test('picks the best audio of a codec', () => {
  assert.equal(pickAudio(formats, 'aac')?.itag, 140)
  assert.equal(pickAudio(formats, 'opus')?.itag, 251)
})

test('lists HLS segments with the init segment first', () => {
  const playlist = '#EXTM3U\n#EXT-X-MAP:URI="init.mp4?a=1"\n#EXTINF:10,\nhttps://cdn.test/0.m4s\n#EXTINF:10,\n1.m4s\n#EXT-X-ENDLIST'
  assert.deepEqual(parseSegments(playlist, 'https://cdn.test/x/list.m3u8'), [
    'https://cdn.test/x/init.mp4?a=1',
    'https://cdn.test/0.m4s',
    'https://cdn.test/x/1.m4s',
  ])
})

test('refuses encrypted streams', () => {
  assert.throws(() => parseSegments('#EXTM3U\n#EXT-X-KEY:METHOD=SAMPLE-AES,URI="skd://x"\n0.m4s', 'https://cdn.test/'), { code: 'protected' })
})
