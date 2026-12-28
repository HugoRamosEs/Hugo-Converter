import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'
import { viaRelay } from '../src/server/youtube/relay.ts'

const RELAY_KEY = 'k'.repeat(32)
const PORT = '18787'
const target = 'https://www.youtube.com/youtubei/v1/player'

test('the relay asks for its key and reaches only YouTube', async (t) => {
  const relay = spawn(process.execPath, ['relay/server.mjs'], { env: { ...process.env, RELAY_KEY, PORT } })
  t.after(() => relay.kill())
  await once(relay.stdout, 'data')
  const statusOf = async (url: string, key = RELAY_KEY) => {
    const headers = { Authorization: `Bearer ${key}`, 'X-Relay-Url': url }
    return (await fetch(`http://127.0.0.1:${PORT}`, { headers })).status
  }

  assert.equal(await statusOf(target, 'wrong'), 401)
  for (const url of [
    '',
    'http://www.youtube.com/youtubei/v1/player',
    'https://www.youtube.com/watch',
    'https://www.youtube.com/youtubei/v1/../../watch',
    'https://www.youtube.com:8443/youtubei/v1/player',
    'https://www.youtube.com@example.com/youtubei/v1/player',
    'https://googlevideo.com.example.com/videoplayback',
    'https://evilgooglevideo.com/videoplayback',
    'http://192.168.1.1/videoplayback',
  ]) {
    assert.equal(await statusOf(url), 403, url)
  }
})

test('requests go through the relay only while it answers', async (t) => {
  assert.equal(await viaRelay(target), null)

  let on = true
  let asked = 0
  const server = createServer((req, res) => {
    asked++
    assert.equal(req.headers.authorization, `Bearer ${RELAY_KEY}`)
    assert.equal(req.headers['x-relay-url'], target)
    assert.equal(req.headers['user-agent'], 'Test')
    if (on) res.setHeader('X-Relay', '1')
    res.writeHead(on ? 403 : 502).end()
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  t.mock.method(console, 'error', () => {})
  process.env.YOUTUBE_RELAY_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  process.env.YOUTUBE_RELAY_KEY = RELAY_KEY
  const init = { headers: { 'User-Agent': 'Test' } }

  // What YouTube answers is returned as it is, also when it refuses.
  assert.equal((await viaRelay(target, init))?.status, 403)
  // A cancelled download does not turn the relay off.
  assert.equal(await viaRelay(target, { ...init, signal: AbortSignal.abort() }), null)
  assert.equal((await viaRelay(target, init))?.status, 403)
  on = false
  assert.equal(await viaRelay(target, init), null)
  // It is off, so it is not asked again for a while.
  assert.equal(await viaRelay(target, init), null)
  assert.equal(asked, 3)
})
