import { ListMusic } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useI18n } from '@/i18n/provider'
import { plural } from '@/i18n/text'
import { formatDuration } from '@/lib/format'
import type { Resolved } from '@/lib/types'
import { useSettings } from '../hooks/use-settings'
import type { OutputFormat } from '../lib/jobs'
import type { DownloadQueue, Snapshot } from '../lib/queue'
import { Cover } from './cover'
import { DownloadPanel } from './download-panel'
import { QualityPicker } from './quality-picker'
import { TrackList } from './track-list'

interface Props {
  result: Resolved
  queue: DownloadQueue
  items: Snapshot['items']
  running: boolean
  onSearch: (link: string) => void
}

type HeaderProps = Pick<Props, 'result' | 'running' | 'onSearch'> & { title: string }

function ResultHeader({ result, title, running, onSearch }: Readonly<HeaderProps>) {
  const { t } = useI18n()
  const { source, kind, tracks, playlistUrl } = result
  const isPlaylist = kind !== 'track'
  const wide = !isPlaylist && source === 'youtube'
  const single = wide ? 'aspect-video w-full max-w-[min(48rem,92dvh)]' : 'aspect-square w-full max-w-64 sm:max-w-80'
  const seconds = tracks.reduce((sum, { duration }) => sum + duration, 0)

  return (
    <div className={`flex gap-5 p-4 sm:gap-7 sm:p-8 lg:px-9 ${isPlaylist ? 'items-center' : 'flex-col'}`}>
      <Cover
        src={tracks.find((track) => track.cover)?.cover}
        wide={wide}
        className={`appear rounded-lg ${isPlaylist ? 'size-24 sm:size-40' : single}`}
      />
      <div className="flex min-w-0 flex-col items-start gap-1.5">
        <h1 className={`line-clamp-3 leading-tight font-extrabold tracking-tight wrap-anywhere ${isPlaylist ? 'text-xl sm:text-3xl' : 'text-2xl sm:text-3xl'}`}>{title}</h1>
        <p className="text-muted flex flex-wrap gap-x-5 tabular-nums">
          <span>{t.result.kinds[kind === 'track' ? source : kind]}</span>
          <span>{isPlaylist ? plural(t.result.tracks, tracks.length) : tracks[0]?.artist}</span>
          {seconds > 0 && <span>{formatDuration(seconds)}</span>}
        </p>
        {playlistUrl && !running && (
          <button type="button" onClick={() => onSearch(playlistUrl)} className="button press mt-3">
            <ListMusic className="size-4" aria-hidden="true" />
            {t.result.openPlaylist}
          </button>
        )}
      </div>
    </div>
  )
}

export function Result({ result, queue, items, running, onSearch }: Readonly<Props>) {
  const { t } = useI18n()
  const { source, kind, tracks, truncated } = result
  const available = tracks.filter((track) => !track.unavailable)
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(available.map(({ id }) => id)))
  const [saved, update] = useSettings()

  useEffect(() => queue.prepare(), [queue])

  // Only YouTube has video.
  const format: OutputFormat = source !== 'youtube' && saved.format === 'mp4' ? 'mp3' : saved.format
  const settings = { ...saved, format }
  const isPlaylist = kind !== 'track'
  const chosen = available.filter(({ id }) => selected.has(id))
  const title = result.title || t.result.untitled
  const locked = items.size > 0
  const heading = (
    <>
      <ResultHeader result={result} title={title} running={running} onSearch={onSearch} />
      {truncated && <p className="bg-notice mx-4 mb-4 rounded-lg px-4 py-3 text-pretty sm:mx-8 lg:mx-9">{source === 'spotify' ? t.result.truncatedSpotify : t.result.truncated}</p>}
    </>
  )

  if (!available.length) {
    return (
      <section aria-label={t.result.label} className="bg-desk grow">
        {heading}
        <p className="text-danger px-4 font-medium sm:px-8 lg:px-9">{t.errors.protected}</p>
      </section>
    )
  }
  return (
    <section aria-label={t.result.label} className="workspace [--above:var(--band)]">
      {/* On small screens the settings go between the title and the tracks, so they are found before a long list. */}
      <div className="workspace-main max-lg:contents">
        {heading}
        {isPlaylist && <TrackList tracks={tracks} items={items} selected={selected} onSelect={setSelected} locked={locked} />}
      </div>
      <div className="workspace-side max-lg:order-1">
        <QualityPicker source={source} settings={settings} heights={tracks[0]!.heights} disabled={locked} onChange={update} />
      </div>
      <div className="workspace-action max-lg:order-3">
        <DownloadPanel
          queue={queue}
          items={items}
          running={running}
          format={format}
          count={isPlaylist ? chosen.length : undefined}
          onStart={() => queue.start(chosen, settings, isPlaylist ? title : null)}
        />
      </div>
    </section>
  )
}
