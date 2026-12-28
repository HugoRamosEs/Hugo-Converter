// The relay answers in 6 seconds at most, so a longer wait means that it is off.
const WAIT_MS = 8000
// Without a pause, every request would wait for a relay that is off.
const PAUSE_MS = 60_000

let pausedUntil = 0

/**
 * Sends a request from the relay in `relay/server.mjs`, which uses a home connection that YouTube does not refuse.
 * Returns null when there is no relay or it is off, so the request can be sent from here.
 */
export async function viaRelay(url: string | URL, init: RequestInit = {}): Promise<Response | null> {
  const { YOUTUBE_RELAY_URL: relay, YOUTUBE_RELAY_KEY: key } = process.env
  if (!relay || !key || Date.now() < pausedUntil) return null

  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${key}`)
  headers.set('X-Relay-Url', String(url))
  const timeout = new AbortController()
  const timer = setTimeout(() => timeout.abort(), WAIT_MS)
  const signal = init.signal ? AbortSignal.any([init.signal, timeout.signal]) : timeout.signal
  try {
    const response = await fetch(relay, { cache: 'no-store', ...init, headers, signal })
    // The tunnel answers by itself when the relay is off.
    if (response.headers.has('X-Relay')) return response
    await response.body?.cancel()
  } catch {
    // A cancelled download says nothing about the relay.
    if (init.signal?.aborted) return null
  } finally {
    clearTimeout(timer)
  }
  console.error('The YouTube relay does not answer')
  pausedUntil = Date.now() + PAUSE_MS
  return null
}
