import { useSyncExternalStore } from 'react'
import { BITRATES, DEFAULT_SETTINGS, FORMATS, HEIGHTS, type Settings } from '../lib/jobs'

const KEY = 'settings:v2'
const listeners = new Set<() => void>()
let current: Settings | undefined

/** Reads saved choices, ignoring values from older versions. */
function read(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>
    return {
      format: FORMATS.find((format) => format === saved.format) ?? DEFAULT_SETTINGS.format,
      bitrate: BITRATES.includes(saved.bitrate!) ? saved.bitrate! : DEFAULT_SETTINGS.bitrate,
      height: HEIGHTS.includes(saved.height!) ? saved.height! : DEFAULT_SETTINGS.height,
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function update(change: Partial<Settings>) {
  current = { ...current!, ...change }
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // Private windows may refuse storage; the choice still works for this visit.
  }
  listeners.forEach((listener) => listener())
}

/** Format and quality choices, remembered between visits. */
export function useSettings() {
  const settings = useSyncExternalStore(
    subscribe,
    () => (current ??= read()),
    () => DEFAULT_SETTINGS,
  )
  return [settings, update] as const
}
