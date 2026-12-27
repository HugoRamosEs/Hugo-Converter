import { ArrowRight, Save } from 'lucide-react'
import { TaskDone, TaskRunning } from '@/components/task-panel'
import { useI18n } from '@/i18n/provider'
import { fill, plural } from '@/i18n/text'
import { isReady, type Doc, type DocumentStore, type State } from '../lib/document-store'
import { actionFor, canProtect, type Settings } from '../lib/plan'

const ZIP_NAME = 'documents'

interface Props {
  store: DocumentStore
  documents: Doc[]
  conversion: State['conversion']
  settings: Settings
}

/** Starts the work and shows how it goes. */
export function DocumentPanel({ store, documents, conversion, settings }: Readonly<Props>) {
  const { t } = useI18n()
  const text = t.documents
  if (!conversion) return <StartButton store={store} documents={documents} settings={settings} />

  const { status, done, total, current, failed, saved } = conversion
  if (status === 'running') {
    const progress = current.engine ? current.value : (done + current.value) / total
    return (
      <div className="player-bar p-4">
        <TaskRunning status={current.engine ? text.engine : fill(text.working, { done, total })} progress={progress} label={t.files.progress} onCancel={() => store.cancel()} />
      </div>
    )
  }

  return (
    <div className="player-bar appear flex flex-col gap-3 p-4">
      <TaskDone status={saved ? t.download.saved : plural(text.failed, failed)} result={saved ? 'done' : 'failed'}>
        {saved && (
          <button type="button" onClick={() => void store.save(ZIP_NAME)} className="btn press grow">
            <Save className="size-4" aria-hidden="true" />
            {t.download.saveAgain}
          </button>
        )}
      </TaskDone>
      {saved && failed > 0 && <p className="text-error text-sm font-medium">{plural(text.failed, failed)}</p>}
    </div>
  )
}

function StartButton({ store, documents, settings }: Readonly<Pick<Props, 'store' | 'documents' | 'settings'>>) {
  const { t } = useI18n()
  const text = t.documents
  const ready = documents.filter(isReady)
  const reading = documents.some(({ info, error }) => !info && !error)
  const action = actionFor(ready.map(({ info }) => info), settings)
  const missingPassword = (settings.protect && canProtect(settings.output) && !settings.password) || ready.some(({ info, password }) => info.locked && !password)
  const count = ready.length
  const convert = count > 1 ? fill(text.convert.other, { count }) : fill(text.convert.one, { format: settings.output.toUpperCase() })
  const labels = { convert, nothing: convert, protect: plural(text.protectAction, count), join: fill(text.joinAction, { count }) }

  /** Says why the work cannot start yet. */
  const reasonFor = (): string | undefined => {
    if (reading || !count) return undefined
    // A joined document with a part missing would be a bad surprise.
    if (settings.join && count < documents.length) return text.broken
    if (missingPassword) return text.missing
    return action === 'nothing' ? text.nothing : undefined
  }
  const reason = reasonFor()
  return (
    <>
      {reason && <p className="text-base-content/80 mb-3 text-center text-sm text-balance">{reason}</p>}
      <button
        type="button"
        disabled={reading || !count || reason !== undefined}
        onClick={() => void store.convert(settings, text.joined, ZIP_NAME)}
        className="btn btn-primary press h-14 w-full text-base shadow-lg shadow-black/20"
      >
        {labels[action]}
        <ArrowRight className="size-5" aria-hidden="true" />
      </button>
    </>
  )
}
