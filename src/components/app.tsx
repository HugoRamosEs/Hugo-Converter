'use client'

import { usePathname } from 'next/navigation'
import dynamic from 'next/dynamic'
import { Activity, useEffect, useState } from 'react'
import { useI18n } from '@/i18n/provider'
import { toolOf } from '@/lib/tools'
import { isBusy } from '@/lib/busy'
import { TOOLS } from '@/lib/types'
import { SiteHeader } from './site-header'
import { ToolNav } from './tool-nav'

const VIEWS = {
  audio: dynamic(() => import('@/features/audio/components/converter').then(({ Converter }) => Converter)),
  images: dynamic(() => import('@/features/images/components/images').then(({ Images }) => Images)),
  documents: dynamic(() => import('@/features/documents/components/documents').then(({ Documents }) => Documents)),
}

/** The whole page. Hidden tools stay alive, so their files and downloads are still there on return. */
export function App() {
  const { t } = useI18n()
  const current = toolOf(usePathname())
  const { title } = t.tools[current]
  const [visits, setVisits] = useState(0)

  useEffect(() => {
    document.documentElement.dataset.tool = current
    document.title = title
  }, [current, title])

  return (
    <>
      <a href="#main" className="skip-link">
        {t.header.skip}
      </a>
      {/* The start is the empty audio tool, unless a download is running. */}
      <SiteHeader tool={current} onHome={() => !isBusy() && setVisits(visits + 1)} />
      <main id="main" tabIndex={-1} className="relative isolate flex grow flex-col overflow-x-clip">
        {TOOLS.map((tool) => {
          const View = VIEWS[tool]
          return (
            <Activity key={tool} mode={tool === current ? 'visible' : 'hidden'}>
              <View key={tool === 'audio' ? visits : undefined} />
            </Activity>
          )
        })}
        <p className="text-muted absolute right-4 bottom-2 -z-1 text-xs tabular-nums sm:right-6">{process.env.NEXT_PUBLIC_VERSION}</p>
      </main>
      <ToolNav current={current} className="tool-bar roomy:hidden" />
    </>
  )
}
