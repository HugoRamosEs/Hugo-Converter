'use client'

import { useEffect, useEffectEvent, useState } from 'react'
import { BRANDS } from '@/components/brand-icon'
import type { Side } from '@/components/scene'
import { Field, Start } from '@/components/start'
import { useI18n } from '@/i18n/provider'
import { fill } from '@/i18n/text'
import { extractLink, parseLink } from '@/lib/links'
import type { Source } from '@/lib/types'
import { useDownloads } from '../hooks/use-downloads'
import { useResolve } from '../hooks/use-resolve'
import { LinkForm } from './link-form'
import { PlatformTabs, PlatformText } from './platform-tabs'
import { Result } from './result'
import { ResultSkeleton } from './result-skeleton'

const SCENES: Record<Source, { from: Side; to: Side }> = {
  youtube: { from: { label: 'YouTube', art: 'youtube' }, to: { label: 'MP4', art: 'video' } },
  soundcloud: { from: { label: 'SoundCloud', art: 'soundcloud' }, to: { label: 'MP3', art: 'wave' } },
  spotify: { from: { label: 'Spotify', art: 'spotify' }, to: { label: 'MP3', art: 'wave' } },
}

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

  // The root element holds the platform, so CSS can colour the page.
  useEffect(() => {
    document.documentElement.dataset.source = source
  }, [source])

  const home = state.status === 'idle'
  const form = (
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
  )

  return (
    <>
      <Field size={home ? 'full' : 'band'} />
      {home ? (
        <Start
          tabs={<PlatformTabs source={source} onChange={choose} />}
          heading={<PlatformText source={source} textOf={(value) => fill(t.platforms.heading, { platform: BRANDS[value].name })} />}
          about={<PlatformText source={source} textOf={(value) => t.platforms[value].about} />}
          scene={SCENES[source]}
          note={<PlatformText source={source} textOf={(value) => t.platforms[value].note} />}
        >
          {form}
        </Start>
      ) : (
        <>
          <div className="flex h-(--band) shrink-0 items-center px-4 sm:px-6">
            <div className="w-full max-w-3xl">{form}</div>
          </div>
          {state.status === 'loading' ? (
            <ResultSkeleton wide={source === 'youtube'} status={state.blocked ? t.platforms.busy : undefined} />
          ) : (
            <Result result={state.result} queue={queue} items={items} running={running} onSearch={search} />
          )}
        </>
      )}
    </>
  )
}
