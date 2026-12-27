import type { MetadataRoute } from 'next'
import { LOCALES } from '@/i18n/locales'
import { languagesOf, SITE_URL } from '@/lib/site'
import { pathOf } from '@/lib/tools'
import { TOOLS } from '@/lib/types'

const absolute = (path: string): string => new URL(path, SITE_URL).href

export default function sitemap(): MetadataRoute.Sitemap {
  return TOOLS.flatMap((tool) => {
    const languages = Object.fromEntries(Object.entries(languagesOf(tool)).map(([language, path]) => [language, absolute(path)]))
    return LOCALES.map((locale) => ({ url: absolute(pathOf(locale, tool)), alternates: { languages } }))
  })
}
