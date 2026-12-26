import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rank } from '../src/server/match.ts'
import { parseEmbed } from '../src/server/spotify/parse.ts'
import { TtlCache } from '../src/server/ttl-cache.ts'
import { backupUrl, parsePlaylistPage, parseSearch } from '../src/server/youtube/parse.ts'

const lockup = (contentId: string, title: string, clock: string, contentType = 'LOCKUP_CONTENT_TYPE_VIDEO') => ({
  lockupViewModel: {
    contentId,
    contentType,
    contentImage: { badges: [{ thumbnailBadgeViewModel: { text: clock } }] },
    metadata: {
      lockupMetadataViewModel: {
        title: { content: title },
        metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: 'Queen - Topic' } }] }] } },
      },
    },
  },
})

test('reads a YouTube playlist page', () => {
  const page = parsePlaylistPage({
    metadata: { playlistMetadataRenderer: { title: 'Rock' } },
    contents: [
      lockup('aaaaaaaaaaa', 'Bohemian Rhapsody', '5:55'),
      lockup('PL123', 'Otra lista', '', 'LOCKUP_CONTENT_TYPE_PLAYLIST'),
      { continuationCommand: { innertubeCommand: {} } },
      { continuationCommand: { token: 'next-page' } },
    ],
  })
  assert.equal(page.title, 'Rock')
  assert.equal(page.next, 'next-page')
  assert.equal(page.tracks.length, 1)
  assert.deepEqual([page.tracks[0]!.artist, page.tracks[0]!.duration], ['Queen', 355])
})

test('reads YouTube search results and skips live streams', () => {
  const video = { videoId: 'a', title: { runs: [{ text: 'Song' }] }, ownerText: { runs: [{ text: 'Artist' }] } }
  const hits = parseSearch([{ videoRenderer: { ...video, lengthText: { simpleText: '3:00' } } }, { videoRenderer: video }])
  assert.deepEqual(hits, [{ id: 'a', title: 'Song', artist: 'Artist', duration: 180 }])
})

test('reads a Spotify playlist and flags the 100 song limit', () => {
  const track = { uri: 'spotify:track:abc', title: 'Song', subtitle: 'One,\u00a0Two', duration: 180_400, entityType: 'track' }
  const entity = { type: 'playlist', id: 'p', title: 'Mix', trackList: Array(100).fill(track) }
  const data = { props: { pageProps: { state: { data: { entity } } } } }
  const resolved = parseEmbed(`<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`)
  assert.equal(resolved?.truncated, true)
  assert.deepEqual([resolved?.tracks[0]!.id, resolved?.tracks[0]!.artist, resolved?.tracks[0]!.duration], ['abc', 'One, Two', 180])
  assert.equal(parseEmbed('<html></html>'), null)
})

test('matches the original version of a song', () => {
  const wanted = { title: 'The Chain - 2004 Remaster', artist: 'Fleetwood Mac', duration: 270 }
  const hits = [
    { id: 'live', title: 'Fleetwood Mac - The Chain (Live)', artist: 'Fleetwood Mac', duration: 272 },
    { id: 'long', title: 'The Chain', artist: 'Fleetwood Mac', duration: 400 },
    { id: 'other', title: 'Dreams', artist: 'Fleetwood Mac', duration: 270 },
    { id: 'good', title: 'The Chain (Official Audio)', artist: 'Fleetwood Mac', duration: 271 },
  ]
  assert.equal(rank(wanted, hits)[0]?.id, 'good')
  assert.ok(!rank(wanted, hits).some(({ id }) => id === 'long' || id === 'other'))
  assert.equal(rank({ ...wanted, title: 'The Chain - Live' }, hits)[0]?.id, 'live')
  assert.equal(rank({ ...wanted, title: 'The Chain (feat. Somebody Nobody Mentions) - Remaster' }, hits)[0]?.id, 'good')
})

test('shares requests in flight and forgets failures', async () => {
  const cache = new TtlCache<number>(1000)
  let calls = 0
  const load = async () => ++calls
  assert.deepEqual(await Promise.all([cache.get('a', load), cache.get('a', load)]), [1, 1])
  await assert.rejects(cache.get('b', () => Promise.reject(new Error('no'))))
  assert.equal(await cache.get('b', load), 2)
})

test('drops a cached value only while it is still the current one', async () => {
  const cache = new TtlCache<number>(1000)
  const old = cache.get('a', async () => 1)
  cache.delete('a')
  const fresh = cache.get('a', async () => 2)
  cache.delete('a', old)
  assert.equal(await cache.get('a', async () => 3), 2)
  cache.delete('a', fresh)
  assert.equal(await cache.get('a', async () => 3), 3)
})

test('finds the backup media server of a link', () => {
  const link = 'https://rr4---sn-aaa.googlevideo.com/videoplayback?mn=sn-aaa%2Csn-bbb&fvip=5&sig=x'
  assert.equal(new URL(backupUrl(link)!).hostname, 'rr5---sn-bbb.googlevideo.com')
  assert.equal(backupUrl('https://rr4---sn-aaa.googlevideo.com/videoplayback?mn=sn-aaa&fvip=5'), null)
  assert.equal(backupUrl('https://rr4---sn-aaa.googlevideo.com/videoplayback?mn=sn-aaa%2Cevil.com/&fvip=5'), null)
})
