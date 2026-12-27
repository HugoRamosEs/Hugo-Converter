import { ArrowRight, Save } from 'lucide-react'
import { TaskDone, TaskRunning } from '@/components/task-panel'
import { useI18n } from '@/i18n/provider'
import { fill, plural } from '@/i18n/text'
import { formatBytes } from '@/lib/format'
import type { ImageStore, Picture, State } from '../lib/image-store'
import { labelOf, type Settings } from '../lib/output'

const ZIP_NAME = 'images'

interface Props {
  store: ImageStore
  pictures: Picture[]
  conversion: State['conversion']
  settings: Settings
  disabled: boolean
}

export function ConvertPanel({ store, pictures, conversion, settings, disabled }: Readonly<Props>) {
  const { t, locale } = useI18n()
  const text = t.images
  const ready = pictures.filter(({ opened }) => opened).length
  const reading = pictures.some(({ opened, error }) => !opened && !error)

  if (!conversion) {
    const label = pictures.length > 1 ? fill(text.convert.other, { count: ready }) : fill(text.convert.one, { format: labelOf(settings.format) })
    return (
      <button type="button" disabled={disabled || reading || !ready} onClick={() => void store.convert(settings, ZIP_NAME)} className="btn btn-primary press h-14 w-full text-base shadow-lg shadow-black/20">
        {label}
        <ArrowRight className="size-5" aria-hidden="true" />
      </button>
    )
  }

  const { status, done, total, before, after, failed } = conversion
  if (status === 'running') {
    return (
      <div className="player-bar p-4">
        <TaskRunning status={fill(text.converting, { done, total })} progress={done / total} label={t.files.progress} onCancel={() => store.cancel()} />
      </div>
    )
  }

  const saved = failed.length < total
  const percent = Math.round((1 - after / before) * 100)
  const sizes = { before: formatBytes(before, locale), after: formatBytes(after, locale), percent }
  return (
    <div className="player-bar appear flex flex-col gap-3 p-4">
      <TaskDone status={saved ? t.download.saved : t.errors[failed[0]!]} result={saved ? 'done' : 'failed'}>
        {saved && (
          <button type="button" onClick={() => void store.save(ZIP_NAME)} className="btn press grow">
            <Save className="size-4" aria-hidden="true" />
            {t.download.saveAgain}
          </button>
        )}
      </TaskDone>
      {saved && <p className="text-base-content/80 order-first text-sm tabular-nums">{fill(percent > 0 ? text.saved.smaller : text.saved.other, sizes)}</p>}
      {saved && failed.length > 0 && <p className="text-error text-sm font-medium">{plural(text.failed, failed.length)}</p>}
    </div>
  )
}
