import 'server-only'
import { AppError } from '../../lib/errors.ts'
import type { Resolved } from '../../lib/types.ts'
import { request } from '../http.ts'
import { parseEmbed } from './parse.ts'

/** Reads the public embed player, which needs no account or API key. */
export async function resolveSpotify(kind: 'track' | 'playlist' | 'album', id: string): Promise<Resolved> {
  const response = await request(`https://open.spotify.com/embed/${kind}/${id}`, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
  })
  const resolved = response.ok ? parseEmbed(await response.text()) : null
  if (!resolved) throw new AppError(response.ok || response.status === 404 ? 'not_found' : 'upstream')
  return resolved
}
