import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { App } from '@/components/app'
import { loadDictionary } from '@/i18n/dictionaries'
import { isLocale, LOCALES } from '@/i18n/locales'
import { I18nProvider } from '@/i18n/provider'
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
  const languages = Object.fromEntries(LOCALES.map((locale) => [locale, pathOf(locale, tool)]))
  return {
    title,
    description,
    alternates: { canonical: pathOf(lang, tool), languages: tool === 'audio' ? { ...languages, 'x-default': '/' } : languages },
    openGraph: { type: 'website', title, description, locale: lang },
  }
}

export default async function Page({ params }: Props) {
  const { lang } = await params
  if (!isLocale(lang)) notFound()
  return (
    <I18nProvider locale={lang} dictionary={await loadDictionary(lang)}>
      <div className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-(--bar) pl-[env(safe-area-inset-left)]">
        <App />
      </div>
    </I18nProvider>
  )
}
