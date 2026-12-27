import { Moon, Sun } from 'lucide-react'
import { useI18n } from '@/i18n/provider'
import { toggleTheme } from '@/lib/theme'
import type { Tool } from '@/lib/types'
import { LanguageMenu } from './language-menu'
import { Logo } from './logo'
import { ToolNav } from './tool-nav'

/** Top bar. On wide screens the tools stay in its exact centre. */
export function SiteHeader({ tool }: Readonly<{ tool: Tool }>) {
  const { t } = useI18n()
  return (
    <header className="grid grid-cols-[1fr_auto] items-center gap-4 px-4 py-2 roomy:grid-cols-[1fr_auto_1fr]">
      <span className="flex items-center gap-3 text-lg font-bold tracking-tight whitespace-nowrap" translate="no">
        <Logo className="size-9 shrink-0" />
        <span className="short:max-md:sr-only">Hugo Converter</span>
      </span>
      <ToolNav current={tool} className="tool-tabs compact:hidden" />
      <div className="flex justify-end gap-1 max-md:-mr-2">
        <LanguageMenu />
        <button type="button" onClick={toggleTheme} aria-label={t.header.theme} title={t.header.theme} className="icon-button press">
          <Sun className="size-5.5 dark:hidden" aria-hidden="true" />
          <Moon className="hidden size-5.5 dark:block" aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}
