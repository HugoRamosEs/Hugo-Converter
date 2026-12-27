import { FileText, Image as ImageIcon, Music } from 'lucide-react'
import { useI18n } from '@/i18n/provider'
import { openTool, pathOf } from '@/lib/tools'
import { TOOLS, type Tool } from '@/lib/types'

const ICONS = { audio: Music, images: ImageIcon, documents: FileText }

/** Links to the tools: tabs in the header, or a bar at the bottom of phones. */
export function ToolNav({ current, className }: Readonly<{ current: Tool; className: string }>) {
  const { t, locale } = useI18n()
  return (
    <nav aria-label={t.header.tools} className={className}>
      {TOOLS.map((tool) => {
        const Icon = ICONS[tool]
        const path = pathOf(locale, tool)
        return (
          <a key={tool} href={path} data-link={tool} aria-current={tool === current ? 'page' : undefined} onClick={(event) => openTool(event, path)} className="tool-link">
            <Icon aria-hidden="true" />
            <span>{t.tools[tool].name}</span>
          </a>
        )
      })}
    </nav>
  )
}
