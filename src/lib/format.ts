import type { Track } from './types.ts'

const UNITS = ['B', 'KB', 'MB', 'GB']

export function formatDuration(seconds: number): string {
  const total = Math.round(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

export function formatBytes(bytes: number, locale: string): string {
  const unit = Math.min(Math.floor(Math.log2(Math.max(bytes, 1)) / 10), UNITS.length - 1)
  const value = bytes / 1024 ** unit
  return `${value.toLocaleString(locale, { maximumFractionDigits: unit > 1 && value < 100 ? 1 : 0 })} ${UNITS[unit]}`
}

/** Turns "3:46" or "1:02:03" into seconds. */
export const parseClock = (text = ''): number =>
  /^\d+(:\d{2}){1,2}$/.test(text) ? text.split(':').reduce((total, part) => total * 60 + Number(part), 0) : 0

/** Removes only what Windows, macOS and Linux forbid, so accents survive. */
export const safeName = (name: string): string =>
  name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150)
    .replace(/(?<![. ])[. ]+$/, '') || 'download'

/** File name without its extension. */
export const baseName = (name: string): string => name.replace(/\.[^.]+$/, '')

/** "Artist - Title.ext", without repeating an artist the title already has. */
export function fileName({ title, artist }: Pick<Track, 'title' | 'artist'>, extension: string): string {
  const repeated = !artist || title.toLowerCase().includes(artist.toLowerCase())
  const name = repeated ? title : `${artist} - ${title}`
  return `${safeName(name)}.${extension}`
}
