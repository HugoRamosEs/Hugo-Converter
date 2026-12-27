import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { App } from '@/components/app'
import { loadDictionary } from '@/i18n/dictionaries'
import { isLocale } from '@/i18n/locales'
import { I18nProvider } from '@/i18n/provider'
import { languagesOf, SITE_URL } from '@/lib/site'
import { pathOf, toolOf } from '@/lib/tools'
import { TOOLS } from '@/lib/types'

type Props = Readonly<PageProps<'/[lang]/[[...tool]]'>>

export const dynamicParams = false
export const generateStaticParams = () => TOOLS.map((tool) => ({ tool: tool === 'audio' ? [] : [tool] }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, tool: [segment = ''] = [] } = await params
  if (!isLocale(lang)) notFound()
  const tool = toolOf(`/${lang}/${segment}`)
  const { title, description } = (await loadDictionary(lang)).tools[tool]
  const url = pathOf(lang, tool)
  return {
    title,
    description,
    alternates: { canonical: url, languages: languagesOf(tool) },
    openGraph: { type: 'website', siteName: 'Hugo Converter', url, title, description, locale: lang, images: { url: `/${lang}/og/${tool}`, width: 1200, height: 630, alt: title } },
    twitter: { card: 'summary_large_image' },
  }
}

export default async function Page({ params }: Props) {
  const { lang, tool: [segment = ''] = [] } = await params
  if (!isLocale(lang)) notFound()
  const dictionary = await loadDictionary(lang)
  const tool = toolOf(`/${lang}/${segment}`)
  // Tells search engines what this is.
  const about = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Hugo Converter',
    url: new URL(pathOf(lang, tool), SITE_URL).href,
    description: dictionary.tools[tool].description,
    applicationCategory: 'MultimediaApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    inLanguage: lang,
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'EUR' },
  }
  return (
    <I18nProvider locale={lang} dictionary={dictionary}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(about).replaceAll('<', String.raw`\u003c`) }} />
      <div className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-(--bar) pl-[env(safe-area-inset-left)]">
        <App />
      </div>
    </I18nProvider>
  )
}
