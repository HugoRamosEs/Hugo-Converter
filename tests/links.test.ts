import assert from 'node:assert/strict'
import { test } from 'node:test'
import { extractLink, parseLink } from '../src/lib/links.ts'
import { pathOf, toolOf } from '../src/lib/tools.ts'
import { TOOLS } from '../src/lib/types.ts'

const VIDEO = 'dQw4w9WgXcQ'
const LIST = 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI'

test('reads every kind of YouTube video link', () => {
  const links = [
    `https://www.youtube.com/watch?v=${VIDEO}&t=10s`,
    `https://youtu.be/${VIDEO}?si=abc`,
    `https://m.youtube.com/watch?v=${VIDEO}`,
    `https://music.youtube.com/watch?v=${VIDEO}`,
    `https://www.youtube.com/shorts/${VIDEO}`,
    `https://www.youtube-nocookie.com/embed/${VIDEO}`,
    `youtube.com/live/${VIDEO}`,
  ]
  for (const link of links) assert.deepEqual(parseLink(link), { source: 'youtube', kind: 'track', id: VIDEO }, link)
})

test('reads YouTube playlists and keeps the one a video belongs to', () => {
  assert.deepEqual(parseLink(`https://www.youtube.com/playlist?list=${LIST}`), { source: 'youtube', kind: 'playlist', id: LIST })
  assert.deepEqual(parseLink(`https://youtu.be/${VIDEO}?list=${LIST}`), {
    source: 'youtube',
    kind: 'track',
    id: VIDEO,
    playlistId: LIST,
  })
})

test('ignores personal mixes, which cannot be listed', () => {
  assert.deepEqual(parseLink(`https://www.youtube.com/watch?v=${VIDEO}&list=RD${VIDEO}`), {
    source: 'youtube',
    kind: 'track',
    id: VIDEO,
  })
})

test('reads SoundCloud links and drops tracking parameters', () => {
  assert.deepEqual(parseLink('https://m.soundcloud.com/forss/flickermood?utm_source=x'), {
    source: 'soundcloud',
    url: 'https://soundcloud.com/forss/flickermood',
  })
  assert.deepEqual(parseLink('https://on.soundcloud.com/AbC12'), { source: 'soundcloud', url: 'https://on.soundcloud.com/AbC12' })
})

test('reads Spotify links, also with a language prefix', () => {
  const id = '4cOdK2wGLETKBW3PvgPWqT'
  assert.deepEqual(parseLink(`https://open.spotify.com/intl-es/track/${id}?si=1`), { source: 'spotify', kind: 'track', id })
  assert.deepEqual(parseLink(`https://open.spotify.com/album/${id}`), { source: 'spotify', kind: 'album', id })
})

test('rejects other sites and look-alike domains', () => {
  const links = ['', 'hola', 'https://evil.com', `https://youtube.com.evil.com/watch?v=${VIDEO}`, `https://evilyoutube.com/watch?v=${VIDEO}`]
  for (const link of [...links, 'https://soundcloud.com/', 'https://open.spotify.com/artist/4cOdK2wGLETKBW3PvgPWqT']) {
    assert.equal(parseLink(link), null, link)
  }
})

test('finds the link inside shared text', () => {
  assert.equal(extractLink('Mira esto: https://youtu.be/abc ¡genial!'), 'https://youtu.be/abc')
  assert.equal(extractLink('  youtu.be/abc '), 'youtu.be/abc')
})

test('every tool has its own address', () => {
  for (const tool of TOOLS) assert.equal(toolOf(pathOf('es', tool)), tool)
  assert.equal(toolOf('/en/unknown'), 'audio')
})
