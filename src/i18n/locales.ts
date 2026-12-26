export const LOCALES = ['en', 'es'] as const
export type Locale = (typeof LOCALES)[number]

/** Cookie that remembers the language picked by hand. */
export const LOCALE_COOKIE = 'locale'

export const isLocale = (value: unknown): value is Locale => LOCALES.includes(value as Locale)

/** Best supported language for an "Accept-Language" header, English by default. */
export function preferredLocale(header: string | null): Locale {
  const wanted = (header ?? '').split(',').map((entry) => {
    const [tag = '', quality] = entry.trim().split(/;\s*q=/)
    return { language: tag.split('-')[0]!.toLowerCase(), weight: quality ? Number(quality) : 1 }
  })
  const languages = wanted.toSorted((a, b) => b.weight - a.weight).map(({ language }) => language)
  return languages.find(isLocale) ?? 'en'
}
