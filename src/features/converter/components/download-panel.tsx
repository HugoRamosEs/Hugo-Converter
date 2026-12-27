import { CircleCheck, Download, RotateCcw, Save, X } from 'lucide-react'
import { useI18n } from '@/i18n/provider'
import { fill, plural } from '@/i18n/text'
import { formatBytes } from '@/lib/format'
import type { OutputFormat } from '../lib/jobs'
import type { DownloadQueue, Snapshot } from '../lib/queue'
import { ProgressBar } from './progress-bar'

interface Props {
  queue: DownloadQueue
  items: Snapshot['items']
  running: boolean
  format: OutputFormat
  /** Number of chosen tracks, only for playlists. */
  count?: number
  onStart: () => void
}

/** The download button, which becomes a progress bar and then a summary. */
export function DownloadPanel({ queue, items, running, format, count, onStart }: Readonly<Props>) {
  const { t, locale } = useI18n()
  const text = t.download
  const list = [...items.values()]

  if (!list.length) {
    return (
      <button type="button" disabled={count === 0} onClick={onStart} className="btn btn-primary press h-14 w-full px-8 text-base shadow-lg shadow-black/20 sm:w-auto">
        <Download className="size-5" aria-hidden="true" />
        {count === undefined ? fill(text.one, { format: format.toUpperCase() }) : plural(text.many, count)}
      </button>
    )
  }

  const [first] = list
  const isPlaylist = count !== undefined
  const done = list.filter(({ state }) => state === 'done').length
  const failed = list.filter(({ state }) => state === 'error').length

  if (running) {
    const progress = list.reduce((sum, item) => sum + (item.state === 'error' ? 1 : item.progress), 0) / list.length
    const percent = Math.round(progress * 100)
    const { received, total, blocked } = first!
    let status = text.preparing
    if (isPlaylist) status = fill(text.count, { done, total: list.length })
    else if (blocked) status = t.platforms.busy
    else if (total > 1024 ** 2) status = fill(text.bytes, { received: formatBytes(received, locale), total: formatBytes(total, locale) })
    return (
      <div className="appear flex items-center gap-4">
        <div className="min-w-0 grow">
          <p className="mb-2 flex justify-between gap-4 font-semibold tabular-nums">
            <span className="truncate">{status}</span>
            <span aria-hidden="true">{percent}%</span>
          </p>
          <ProgressBar value={progress} label={text.progress} valueText={status} className="bg-base-content/15 relative h-1.5 rounded-full" />
        </div>
        <button type="button" onClick={() => queue.reset()} aria-label={text.cancel} title={text.cancel} className="icon-button press shrink-0">
          <X className="size-6" aria-hidden="true" />
        </button>
      </div>
    )
  }

  const nothing = done === 0
  let status = text.saved
  if (nothing) status = isPlaylist ? text.failed : t.errors[first!.error!]
  else if (failed) status = fill(text.partial, { done, failed })
  return (
    <div className="appear flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <output className={`flex items-center gap-2 text-lg font-semibold text-pretty ${nothing ? 'text-error' : ''}`}>
        {!failed && <CircleCheck className="fill-success text-base-100 pop size-7 shrink-0" aria-hidden="true" />}
        {status}
      </output>
      <div className="flex shrink-0 flex-wrap gap-2 max-sm:*:grow">
        {failed > 0 && (
          <button type="button" onClick={() => queue.retry()} className="btn btn-primary press">
            <RotateCcw className="size-4" aria-hidden="true" />
            {text.retry}
          </button>
        )}
        {done > 0 && (
          <button type="button" onClick={() => queue.save()} className="btn press">
            <Save className="size-4" aria-hidden="true" />
            {text.saveAgain}
          </button>
        )}
        <button type="button" onClick={() => queue.reset()} className="btn btn-ghost press">
          {text.change}
        </button>
      </div>
    </div>
  )
}
