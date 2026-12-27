import { Moon, Sun } from 'lucide-react'
import { useI18n } from '@/i18n/provider'
import { openTool, pathOf } from '@/lib/tools'
import { toggleTheme } from '@/lib/theme'
import type { Tool } from '@/lib/types'
import { LanguageMenu } from './language-menu'
import { Logo } from './logo'
import { ToolNav } from './tool-nav'

interface Props {
  tool: Tool
  /** Called when the name of the app takes back to the start. */
  onHome: () => void
}

export function SiteHeader({ tool, onHome }: Readonly<Props>) {
  const { t, locale } = useI18n()
  const home = pathOf(locale, 'audio')
  return (
    <header className="bg-paper border-line z-10 box-content flex h-[calc(var(--header)-1px)] shrink-0 items-center gap-6 border-b px-4 sm:px-6">
      <a
        href={home}
        onClick={(event) => {
          if (openTool(event, home)) onHome()
        }}
        className="press flex h-11 items-center gap-2.5 rounded-lg text-lg font-extrabold tracking-tight whitespace-nowrap font-stretch-[112%]"
        translate="no"
      >
        <Logo className="size-8 shrink-0" />
        Hugo Converter
      </a>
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
