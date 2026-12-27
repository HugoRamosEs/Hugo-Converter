'use client'

import { createContext, use, useMemo, useState, type ReactNode } from 'react'
import { loadDictionary, type Dictionary } from './dictionaries'
import { pathOf, toolOf } from '@/lib/tools'
import { LOCALE_COOKIE, type Locale } from './locales'

interface I18n {
  locale: Locale
  t: Dictionary
  changeLocale: (locale: Locale) => Promise<void>
}

const I18nContext = createContext<I18n | null>(null)

interface Props {
  locale: Locale
  dictionary: Dictionary
  children: ReactNode
}

/** Shares the texts of the page and swaps them in place, so running downloads survive a language change. */
export function I18nProvider({ locale, dictionary, children }: Readonly<Props>) {
  const [active, setActive] = useState({ locale, t: dictionary })

  const value = useMemo(() => {
    const changeLocale = async (next: Locale) => {
      const t = await loadDictionary(next)
      setActive({ locale: next, t })
      document.documentElement.lang = next
      document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
      window.history.replaceState(null, '', pathOf(next, toolOf(window.location.pathname)))
    }
    return { ...active, changeLocale }
  }, [active])

  return <I18nContext value={value}>{children}</I18nContext>
}

export function useI18n(): I18n {
  const value = use(I18nContext)
  if (!value) throw new Error('useI18n needs an I18nProvider')
  return value
}
