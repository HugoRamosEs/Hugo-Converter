import { LOCALES } from '../i18n/locales.ts'
import { pathOf } from './tools.ts'
import type { Tool } from './types.ts'

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL
export const SITE_URL = new URL(host ? `https://${host}` : 'http://localhost:3000')

/** Address of a tool in every language, for search engines. Only the start page can choose the language by itself. */
export const languagesOf = (tool: Tool): Record<string, string> => ({
  ...Object.fromEntries(LOCALES.map((locale) => [locale, pathOf(locale, tool)])),
  'x-default': tool === 'audio' ? '/' : pathOf('en', tool),
})
