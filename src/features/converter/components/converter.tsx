'use client'

import { useEffect, useEffectEvent, useState } from 'react'
import { SiteHeader } from '@/components/site-header'
import { useI18n } from '@/i18n/provider'
import { extractLink, parseLink } from '@/lib/links'
import type { Source } from '@/lib/types'
import { useDownloads } from '../hooks/use-downloads'
import { useGlide } from '../hooks/use-glide'
import { useResolve } from '../hooks/use-resolve'
import { LinkForm } from './link-form'
import { PlatformHero } from './platform-hero'
import { PlatformTabs } from './platform-tabs'
import { PlatformText } from './platform-text'
import { Result } from './result'
import { ResultSkeleton } from './result-skeleton'

export function Converter() {
  const { t } = useI18n()
  const [source, setSource] = useState<Source>('youtube')
  const [link, setLink] = useState('')
  const { state, resolve, clear } = useResolve()
  const { queue, running, items } = useDownloads()

  const change = (text: string) => {
    setLink(text)
    const detected = parseLink(extractLink(text))
    if (detected) setSource(detected.source)
  }

  const search = (text: string) => {
    const url = extractLink(text)
    change(url)
    queue.reset()
    void resolve(url)
  }

  const start = () => {
    setLink('')
    queue.reset()
    clear()
  }

  const choose = (next: Source) => {
    setSource(next)
    start()
  }

  // Opens links sent from the Android share menu or from "/?url=…".
  const openShared = useEffectEvent(() => {
    const params = new URLSearchParams(window.location.search)
    const shared = params.get('url') || params.get('text')
    if (!shared) return
    window.history.replaceState(null, '', window.location.pathname)
    search(shared)
  })
  useEffect(() => {
    const timer = setTimeout(openShared)
    return () => clearTimeout(timer)
  }, [])

  // A link pasted anywhere on the page is searched, with no need to focus the field.
  const pasteAnywhere = useEffectEvent((event: ClipboardEvent) => {
    const text = event.clipboardData?.getData('text') ?? ''
    if (event.target instanceof HTMLInputElement || running || !parseLink(extractLink(text))) return
    search(text)
  })
  useEffect(() => {
    const listen = (event: ClipboardEvent) => pasteAnywhere(event)
    document.addEventListener('paste', listen)
    return () => document.removeEventListener('paste', listen)
  }, [])

  // The root element holds the platform and the activity, so CSS can colour and animate the page.
  const busy = state.status === 'loading' || running
  useEffect(() => {
    const root = document.documentElement
    root.dataset.source = source
    root.toggleAttribute('data-busy', busy)
  }, [source, busy])

  const home = state.status === 'idle'
  const form = useGlide<HTMLDivElement>(home)

  return (
    <>
      <SiteHeader>
        <PlatformTabs value={source} onChange={choose} disabled={running} />
      </SiteHeader>
      <main className="stage flex grow flex-col px-4 sm:px-6 md:mx-2 md:rounded-box">
        <div className={`mx-auto flex w-full max-w-2xl flex-col items-center text-center ${home ? 'my-auto gap-6 py-8 sm:gap-8 short:gap-4 short:py-4' : 'py-5 sm:py-6'}`}>
          {home && <PlatformHero key={source} source={source} />}
          <div ref={form} className="relative z-10 w-full">
            <LinkForm
              source={source}
              value={link}
              onChange={change}
              onSearch={search}
              onClear={start}
              loading={state.status === 'loading'}
              disabled={running}
              error={home ? state.error : undefined}
            />
          </div>
          {home && (
            <p key={`${source}-note`} className="rise text-base-content/75 w-full text-sm text-pretty [--i:4]">
              <PlatformText source={source} textOf={(option) => t.platforms[option].note} />
            </p>
          )}
        </div>
        {!home && (
          <div className="mx-auto w-full max-w-5xl grow">
            {state.status === 'loading' ? (
              <>
                <ResultSkeleton wide={source === 'youtube'} />
                <output className="block pt-6 text-center font-medium sm:text-left">{state.blocked && t.platforms.busy}</output>
              </>
            ) : (
              <Result result={state.result} queue={queue} items={items} running={running} onSearch={search} />
            )}
          </div>
        )}
        <p className="text-base-content/75 py-4 text-right text-xs tabular-nums">{process.env.NEXT_PUBLIC_VERSION}</p>
      </main>
    </>
  )
}
