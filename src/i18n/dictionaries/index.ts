import type { Locale } from '../locales'
import type { Dictionary } from './en'

const loaders: Record<Locale, () => Promise<Dictionary>> = {
  en: () => import('./en').then(({ en }) => en),
  es: () => import('./es').then(({ es }) => es),
}

/** Loads one language, so the browser never gets the other until it is needed. */
export const loadDictionary = (locale: Locale): Promise<Dictionary> => loaders[locale]()

export type { Dictionary }
