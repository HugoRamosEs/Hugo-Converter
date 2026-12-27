import 'server-only'
import { AppError } from '../../lib/errors.ts'
import type { Resolved } from '../../lib/types.ts'
import { request } from '../http.ts'
import { parseEmbed } from './parse.ts'

const ATTEMPTS = 3

/** Spotify answers about one in twenty requests with a temporary error, so those are repeated. */
async function requestEmbed(path: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const response = await request(`https://open.spotify.com/embed/${path}`, { headers: { 'User-Agent': 'Mozilla/5.0' } })
    if (response.status < 500 || attempt === ATTEMPTS) return response
    await response.body?.cancel()
  }
}

/** Reads the public embed player, which needs no account or API key. */
export async function resolveSpotify(kind: 'track' | 'playlist' | 'album', id: string): Promise<Resolved> {
  const response = await requestEmbed(`${kind}/${id}`)
  const resolved = response.ok ? parseEmbed(await response.text()) : null
  if (!resolved) throw new AppError(response.ok || response.status === 404 ? 'not_found' : 'upstream')
  return resolved
}
