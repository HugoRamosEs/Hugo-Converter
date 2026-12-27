import { FileText, Image as ImageIcon, Music } from 'lucide-react'
import type { MouseEvent } from 'react'
import { useI18n } from '@/i18n/provider'
import { pathOf } from '@/lib/tools'
import { TOOLS, type Tool } from '@/lib/types'

const ICONS = { audio: Music, images: ImageIcon, documents: FileText }

/** Links to the tools: tabs in the header, or a bar at the bottom of phones. */
export function ToolNav({ current, className }: Readonly<{ current: Tool; className: string }>) {
  const { t, locale } = useI18n()

  // All the tools are already on the page, so the address changes without asking the server for anything.
  const open = (event: MouseEvent, tool: Tool) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (tool !== current) window.history.pushState(null, '', pathOf(locale, tool))
  }

  return (
    <nav aria-label={t.header.tools} className={className}>
      {TOOLS.map((tool) => {
        const Icon = ICONS[tool]
        return (
          <a key={tool} href={pathOf(locale, tool)} aria-current={tool === current ? 'page' : undefined} onClick={(event) => open(event, tool)} className="tool-link press">
            <Icon aria-hidden="true" />
            <span>{t.tools[tool].name}</span>
          </a>
        )
      })}
    </nav>
  )
}
