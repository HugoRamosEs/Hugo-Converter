'use client'

import { usePathname } from 'next/navigation'
import dynamic from 'next/dynamic'
import { Activity, useEffect } from 'react'
import { useI18n } from '@/i18n/provider'
import { toolOf } from '@/lib/tools'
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

  useEffect(() => {
    document.documentElement.dataset.tool = current
    document.title = title
  }, [current, title])

  return (
    <>
      <SiteHeader tool={current} />
      <main className="stage flex grow flex-col px-4 sm:px-6 md:mx-2 md:rounded-box">
        {TOOLS.map((tool) => {
          const View = VIEWS[tool]
          return (
            <Activity key={tool} mode={tool === current ? 'visible' : 'hidden'}>
              <View />
            </Activity>
          )
        })}
        <p className="text-base-content/75 mt-auto py-4 text-right text-xs tabular-nums">{process.env.NEXT_PUBLIC_VERSION}</p>
      </main>
      <ToolNav current={current} className="tool-bar roomy:hidden" />
    </>
  )
}
