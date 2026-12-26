import { notFound } from 'next/navigation'
import { Converter } from '@/features/converter/components/converter'
import { loadDictionary } from '@/i18n/dictionaries'
import { isLocale } from '@/i18n/locales'
import { I18nProvider } from '@/i18n/provider'

export default async function Page({ params }: Readonly<PageProps<'/[lang]'>>) {
  const { lang } = await params
  if (!isLocale(lang)) notFound()
  return (
    <I18nProvider locale={lang} dictionary={await loadDictionary(lang)}>
      <div className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] md:pb-2">
        <Converter />
      </div>
    </I18nProvider>
  )
}
