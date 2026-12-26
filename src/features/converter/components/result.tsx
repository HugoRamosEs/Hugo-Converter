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
  const seconds = tracks.reduce((sum, { duration }) => sum + duration, 0)
  const time = seconds > 0 && formatDuration(seconds)

  return (
    <div className="flex flex-col items-center gap-5 pt-1 text-center sm:flex-row sm:items-end sm:gap-7 sm:pt-4 sm:text-left">
      <Cover
        src={tracks.find((track) => track.cover)?.cover}
        wide={wide}
        className={`pop rounded-box shadow-xl shadow-black/30 ${wide ? 'aspect-video w-full max-w-sm sm:w-80 lg:w-96 short:w-56' : 'size-48 sm:size-56 short:size-32'}`}
      />
      <div className="flex min-w-0 flex-col items-center gap-2 sm:items-start">
        <p className="rise text-sm font-semibold [--i:1]">{t.result.kinds[kind === 'track' ? source : kind]}</p>
        <h1 className="rise line-clamp-3 text-2xl leading-tight font-extrabold tracking-tight text-balance wrap-anywhere [--i:2] sm:text-3xl lg:text-4xl">
          {title}
        </h1>
        <p className="rise text-base-content/80 tabular-nums [--i:3]">
          {[isPlaylist ? plural(t.result.tracks, tracks.length) : tracks[0]?.artist, time].filter(Boolean).join(' · ')}
        </p>
        {playlistUrl && !running && (
          <button type="button" onClick={() => onSearch(playlistUrl)} className="btn press mt-1">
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
  const panel = (
    <DownloadPanel
      queue={queue}
      items={items}
      running={running}
      format={format}
      count={isPlaylist ? chosen.length : undefined}
      onStart={() => queue.start(chosen, settings, isPlaylist ? title : null)}
    />
  )

  return (
    <section aria-label={t.result.label} className="flex flex-col gap-6 sm:gap-8">
      <ResultHeader result={result} title={title} running={running} onSearch={onSearch} />

      {truncated && (
        <p className="bg-warning text-warning-content rounded-box px-4 py-3 text-pretty">
          {source === 'spotify' ? t.result.truncatedSpotify : t.result.truncated}
        </p>
      )}

      {available.length === 0 ? (
        <p className="text-error text-center font-medium sm:text-left">{t.errors.protected}</p>
      ) : (
        <>
          <div className="rise flex flex-col gap-3 [--i:4] sm:flex-row sm:flex-wrap sm:items-center">
            <QualityPicker source={source} settings={settings} heights={tracks[0]!.heights} disabled={locked} onChange={update} />
            {!isPlaylist && <div className={locked ? 'w-full sm:mt-3' : 'max-sm:mt-2 sm:ml-auto'}>{panel}</div>}
          </div>
          {isPlaylist && (
            <>
              <TrackList tracks={tracks} items={items} selected={selected} onSelect={setSelected} locked={locked} />
              {/* Stays in view while the list scrolls, like the bar of a music player. */}
              <div className={`sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-10 fade-under text-center ${locked ? '' : 'short:relative short:bottom-auto'}`}>
                {locked ? <div className="player-bar p-4 text-left">{panel}</div> : panel}
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}
