import { Moon, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import { useI18n } from '@/i18n/provider'
import { toggleTheme } from '@/lib/theme'
import { LanguageMenu } from './language-menu'
import { Logo } from './logo'

/** Top bar. Its children stay in the exact centre, or on their own row on narrow screens. */
export function SiteHeader({ children }: Readonly<{ children: ReactNode }>) {
  const { t } = useI18n()
  return (
    <header className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-2 md:grid-cols-[1fr_auto_1fr]">
      <span className="flex items-center gap-3 text-lg font-bold tracking-tight whitespace-nowrap" translate="no">
        <Logo className="size-9 shrink-0" />
        Hugo Converter
      </span>
      <div className="flex justify-end gap-1 max-md:-mr-2 md:order-last">
        <LanguageMenu />
        <button type="button" onClick={toggleTheme} aria-label={t.header.theme} title={t.header.theme} className="icon-button press">
          <Sun className="size-5.5 dark:hidden" aria-hidden="true" />
          <Moon className="hidden size-5.5 dark:block" aria-hidden="true" />
        </button>
      </div>
      <div className="max-md:col-span-2">{children}</div>
    </header>
  )
}
