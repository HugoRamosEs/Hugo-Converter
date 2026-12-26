import { Globe } from 'lucide-react'
import { useI18n } from '@/i18n/provider'
import { LOCALES, type Locale } from '@/i18n/locales'

const NAMES: Record<Locale, string> = { en: 'English', es: 'Español' }

/** Icon that opens the native list of languages, which works well on every device. */
export function LanguageMenu() {
  const { locale, t, changeLocale } = useI18n()
  return (
    <span className="icon-button press has-focus-visible:outline-base-content relative has-focus-visible:outline-2" title={t.header.language}>
      <Globe className="size-5.5" aria-hidden="true" />
      <select
        name="language"
        aria-label={t.header.language}
        value={locale}
        onChange={(event) => void changeLocale(event.target.value as Locale)}
        className="bg-base-100 text-base-content absolute inset-0 cursor-pointer appearance-none text-base opacity-0"
      >
        {LOCALES.map((option) => (
          <option key={option} value={option} lang={option}>
            {NAMES[option]}
          </option>
        ))}
      </select>
    </span>
  )
}
