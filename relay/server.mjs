// Sends YouTube requests from a home connection, because YouTube often refuses the ones from Vercel.
// It has no dependencies, so it runs with only Node.js 20 or later. See "YouTube relay" in the README.
import { createHash, timingSafeEqual } from 'node:crypto'
import { setDefaultResultOrder } from 'node:dns'
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { json } from 'node:stream/consumers'
import { pipeline } from 'node:stream/promises'

const { RELAY_KEY = '', PORT = '8787' } = process.env
if (RELAY_KEY.length < 32) throw new Error('Set RELAY_KEY with at least 32 characters')

// YouTube ties each link to one address, so requests must not alternate between IPv4 and IPv6.
setDefaultResultOrder('ipv4first')

// Shorter than the wait of the app, so a slow answer from YouTube does not look like a relay that is off.
const TIMEOUT_MS = 6000
const MAX_REDIRECTS = 3
const SENT = ['content-type', 'range', 'user-agent']
const RETURNED = ['content-length', 'content-range', 'content-type']

const digest = (text) => createHash('sha256').update(text).digest()
const expected = digest(`Bearer ${RELAY_KEY}`)

/** Only YouTube can be reached, even by someone who has the key. */
function allowed(address, base) {
  const url = URL.canParse(address, base) ? new URL(address, base) : null
  if (url?.protocol !== 'https:' || url.port || url.username) return null
  const api = url.hostname === 'www.youtube.com' && url.pathname.startsWith('/youtubei/v1/')
  const media = url.hostname.endsWith('.googlevideo.com') && url.pathname === '/videoplayback'
  return api || media ? url : null
}

const pick = (names, read) => Object.fromEntries(names.flatMap((name) => (read(name) ? [[name, read(name)]] : [])))

async function ask(url, init, redirects = 0) {
  const response = await fetch(url, { ...init, redirect: 'manual' })
  const next = response.headers.get('location')
  if (!next) return response
  await response.body?.cancel()
  const target = allowed(next, url)
  if (!target || redirects === MAX_REDIRECTS) throw new Error('Redirect refused')
  return ask(target, init, redirects + 1)
}

async function handle(req, res) {
  if (!timingSafeEqual(digest(req.headers.authorization ?? ''), expected)) return res.writeHead(401).end()
  const target = allowed(req.headers['x-relay-url'] ?? '')
  if (!target || !['GET', 'POST'].includes(req.method)) return res.writeHead(403).end()

  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS)
  res.on('close', () => stop.abort())
  // Tells the app that this answer comes from here and not from the tunnel.
  res.setHeader('X-Relay', '1')
  try {
    const response = await ask(target, {
      method: req.method,
      // Compressed answers would not match the length that is returned.
      headers: { ...pick(SENT, (name) => req.headers[name]), 'accept-encoding': 'identity' },
      ...(req.method === 'POST' && { body: JSON.stringify(await json(req)) }),
      signal: stop.signal,
    })
    clearTimeout(timer)
    res.writeHead(response.status, pick(RETURNED, (name) => response.headers.get(name)))
    if (response.body) await pipeline(Readable.fromWeb(response.body), res)
    else res.end()
  } catch {
    clearTimeout(timer)
    if (res.headersSent) res.destroy()
    else res.writeHead(502).end()
  }
}

// Only this computer can connect. The tunnel is what makes it reachable.
createServer(handle).listen(Number(PORT), '127.0.0.1', () => console.log(`Listening on port ${PORT}`))
