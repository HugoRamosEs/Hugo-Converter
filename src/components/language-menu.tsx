import { Check, Globe } from 'lucide-react'
import { useI18n } from '@/i18n/provider'
import { LOCALES, type Locale } from '@/i18n/locales'

const NAMES: Record<Locale, string> = { en: 'English', es: 'Español' }
const LIST = 'language-list'

/** Icon that opens the list of languages. The browser closes it on Escape or a click outside. */
export function LanguageMenu() {
  const { locale, t, changeLocale } = useI18n()
  return (
    <>
      <button type="button" popoverTarget={LIST} aria-label={t.header.language} title={t.header.language} className="icon-button press language-button">
        <Globe className="size-5.5" aria-hidden="true" />
      </button>
      <ul id={LIST} popover="auto" className="language-list" aria-label={t.header.language}>
        {LOCALES.map((option) => (
          <li key={option}>
            <button
              type="button"
              lang={option}
              aria-current={option === locale}
              popoverTarget={LIST}
              popoverTargetAction="hide"
              onClick={() => void changeLocale(option)}
              className="press hoverable text-muted aria-current:text-ink flex h-11 w-full items-center justify-between gap-6 rounded-md px-3 font-semibold"
            >
              {NAMES[option]}
              <Check className={`text-brand-ink size-5 ${option === locale ? '' : 'invisible'}`} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
