import type { MetadataRoute } from 'next'
import { loadDictionary } from '@/i18n/dictionaries'
import { isLocale, LOCALES } from '@/i18n/locales'
import { pathOf } from '@/lib/tools'
import { TOOLS } from '@/lib/types'

export const dynamic = 'force-static'
export const dynamicParams = false
export const generateStaticParams = () => LOCALES.map((lang) => ({ lang }))

/** Makes the app installable and adds it to the share menu on Android. */
export async function GET(_request: Request, { params }: RouteContext<'/[lang]/manifest.webmanifest'>) {
  const { lang } = await params
  if (!isLocale(lang)) return new Response(null, { status: 404 })
  const { description, tools } = await loadDictionary(lang)
  const manifest: MetadataRoute.Manifest = {
    id: '/',
    scope: '/',
    start_url: `/${lang}`,
    name: 'Hugo Converter',
    short_name: 'Converter',
    description,
    lang,
    display: 'standalone',
    background_color: '#f0f0f0',
    theme_color: '#f0f0f0',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: TOOLS.map((tool) => ({ name: tools[tool].name, url: pathOf(lang, tool) })),
    share_target: { action: `/${lang}`, method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
  }
  return Response.json(manifest, { headers: { 'Content-Type': 'application/manifest+json' } })
}
