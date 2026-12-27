import type { SearchHit } from './youtube/parse.ts'

const MAX_DRIFT_SECONDS = 12
const OTHER_VERSIONS = /\b(live|en vivo|en directo|cover|remix|karaoke|instrumental|sped up|slowed|nightcore|8d|acoustic|reaction)\b/gi
const OFFICIAL = /\b(official audio|audio oficial|official video|v[ií]deo oficial|visuali[sz]er)\b/i

const words = (text: string): string[] =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? []

const versions = (text: string): Set<string> => new Set(text.toLowerCase().match(OTHER_VERSIONS))

/** Share of the wanted words that appear in the found text, from 0 to 1. */
function overlap(wanted: string, found: string): number {
  const target = words(wanted)
  const available = new Set(words(found))
  return target.length ? target.filter((word) => available.has(word)).length / target.length : 0
}

/** Rates how likely a search result is the wanted song. Null means "no". */
export function score(wanted: Omit<SearchHit, 'id'>, hit: SearchHit): number | null {
  const drift = Math.abs(wanted.duration - hit.duration)
  if (wanted.duration && drift > MAX_DRIFT_SECONDS) return null

  const text = `${hit.artist} ${hit.title}`
  const mainTitle = wanted.title.replace(/[([](?:feat|ft|with|con)\b[^)\]]*[)\]]/i, '').replace(/ - .*$/, '')
  const title = overlap(mainTitle, text)
  const artist = overlap(wanted.artist.split(',')[0]!, text)
  if (title < 0.6 || artist < 0.5) return null

  // Live, remixed and similar versions only match each other.
  const mismatches = versions(wanted.title).symmetricDifference(versions(hit.title)).size
  return title * 4 + artist * 3 - drift / 4 - mismatches * 5 + (OFFICIAL.test(hit.title) ? 0.5 : 0)
}

export const rank = (wanted: Omit<SearchHit, 'id'>, hits: SearchHit[], limit = 3): SearchHit[] =>
  hits
    .flatMap((hit) => {
      const value = score(wanted, hit)
      return value !== null && value > 0 ? { hit, value } : []
    })
    .sort((a, b) => b.value - a.value)
    .slice(0, limit)
    .map(({ hit }) => hit)
