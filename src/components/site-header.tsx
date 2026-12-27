import { Moon, Sun } from 'lucide-react'
import { useI18n } from '@/i18n/provider'
import { toggleTheme } from '@/lib/theme'
import type { Tool } from '@/lib/types'
import { LanguageMenu } from './language-menu'
import { Logo } from './logo'
import { ToolNav } from './tool-nav'

export function SiteHeader({ tool }: Readonly<{ tool: Tool }>) {
  const { t } = useI18n()
  return (
    <header className="bg-paper border-line z-10 box-content flex h-[calc(var(--header)-1px)] shrink-0 items-center gap-6 border-b px-4 sm:px-6">
      <span className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight whitespace-nowrap font-stretch-[112%]" translate="no">
        <Logo className="size-8 shrink-0" />
        Hugo Converter
      </span>
      <ToolNav current={tool} className="tool-tabs compact:hidden" />
      <div className="-mr-2 ml-auto flex">
        <LanguageMenu />
        <button type="button" onClick={toggleTheme} aria-label={t.header.theme} title={t.header.theme} className="icon-button press">
          <Sun className="size-5.5 dark:hidden" aria-hidden="true" />
          <Moon className="hidden size-5.5 dark:block" aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}
