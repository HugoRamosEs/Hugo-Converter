'use client'

import { useState, useSyncExternalStore } from 'react'
import { FileStart } from '@/components/file-start'
import { useFiles } from '@/components/use-files'
import { useI18n } from '@/i18n/provider'
import { DocumentStore, EMPTY, isReady } from '../lib/document-store'
import { ACCEPTED, actionFor, isDocument, suggested, type Settings } from '../lib/plan'
import { DocumentList } from './document-list'
import { DocumentPanel } from './document-panel'
import { DocumentSettings } from './document-settings'

export function Documents() {
  const { t } = useI18n()
  const [store] = useState(() => new DocumentStore())
  const { documents, conversion } = useSyncExternalStore(store.subscribe, store.get, () => EMPTY)
  /** Only what the person chose. The rest follows the files. */
  const [chosen, setChosen] = useState<Partial<Settings>>({})
  const [rejected, setRejected] = useState(false)

  const add = (files: File[]) => {
    const accepted = files.filter(isDocument)
    setRejected(!accepted.length)
    if (!documents.length) setChosen({})
    if (accepted.length) void store.add(accepted)
  }
  const dragging = useFiles(add)

  const error = rejected ? t.files.unsupported : undefined
  if (!documents.length) {
    return <FileStart text={t.documents} sheets={['DOC', 'PDF', 'DOCX']} accept={ACCEPTED} dragging={dragging} error={error} onFiles={add} />
  }

  const files = documents.filter(isReady).map(({ info }) => info)
  const settings = { ...suggested(files.map(({ format }) => format)), ...chosen }
  const running = conversion?.status === 'running'
  return (
    <div className="mx-auto grid w-full max-w-6xl grow content-start gap-4 pt-4 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-5 lg:pt-5">
      <section aria-label={t.documents.list} data-dragging={dragging || undefined} className="data-dragging:outline-brand flex min-w-0 flex-col gap-3 rounded-3xl outline-offset-8 data-dragging:outline-2 data-dragging:outline-dashed">
        <DocumentList store={store} documents={documents} ordered={actionFor(files, settings) === 'join'} disabled={running} onAdd={add} />
        <p role="alert" className="text-error font-medium empty:hidden">
          {error}
        </p>
      </section>

      <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4 lg:self-start">
        <DocumentSettings
          settings={settings}
          count={files.length}
          fromPdf={settings.output !== 'pdf' && files.some(({ format }) => format === 'pdf')}
          disabled={running}
          onChange={(change) => {
            setChosen((current) => ({ ...current, ...change }))
            store.settingsChanged()
          }}
        />
        <div className="sticky bottom-[calc(var(--bar)+0.5rem)] z-10 max-lg:fade-under lg:static">
          <DocumentPanel store={store} documents={documents} conversion={conversion} settings={settings} />
        </div>
      </aside>
    </div>
  )
}
