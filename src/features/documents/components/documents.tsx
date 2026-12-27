'use client'

import { FileOutput, FilePen, Files, LockKeyhole, LockKeyholeOpen } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { FileStart, type Point } from '@/components/file-start'
import { Field } from '@/components/start'
import { useFiles } from '@/components/use-files'
import { WorkTitle } from '@/components/work-title'
import { useI18n } from '@/i18n/provider'
import { DocumentStore, EMPTY, isReady } from '../lib/document-store'
import { ACCEPTED, actionFor, isDocument, suggested, type Settings } from '../lib/plan'
import { DocumentList } from './document-list'
import { DocumentPanel } from './document-panel'
import { DocumentPreview } from './document-preview'
import { DocumentSettings } from './document-settings'

const POINTS = [
  { name: 'pdf', Icon: FileOutput, from: { label: 'DOCX', art: 'text' }, to: { label: 'PDF', art: 'text' } },
  { name: 'word', Icon: FilePen, from: { label: 'PDF', art: 'text' }, to: { label: 'DOCX', art: 'text' } },
  { name: 'join', Icon: Files, from: { label: 'DOCX + PDF', art: 'parts' }, to: { label: 'PDF', art: 'text' } },
  { name: 'protect', Icon: LockKeyhole, from: { label: 'PDF', art: 'text' }, to: { label: 'PDF', art: 'lock' } },
  { name: 'unlock', Icon: LockKeyholeOpen, from: { label: 'PDF', art: 'lock' }, to: { label: 'PDF', art: 'text' } },
] as const satisfies (Omit<Point, 'label'> & { name: string })[]

export function Documents() {
  const { t } = useI18n()
  const [store] = useState(() => new DocumentStore())
  const { documents, engine, conversion } = useSyncExternalStore(store.subscribe, store.get, () => EMPTY)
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
    return (
      <>
        <Field size="full" />
        <FileStart text={t.documents} points={POINTS.map((point) => ({ ...point, label: t.documents.points[point.name] }))} accept={ACCEPTED} dragging={dragging} error={error} onFiles={add} />
      </>
    )
  }

  const files = documents.filter(isReady).map(({ info }) => info)
  const settings = { ...suggested(files.map(({ format }) => format)), ...chosen }
  const running = conversion?.status === 'running'
  const joining = actionFor(files, settings) === 'join'
  return (
    <>
      <Field size="none" />
      <WorkTitle>{t.documents.heading}</WorkTitle>
      <div className="workspace">
        {/* On small screens the settings go between the list and the preview. */}
        <div data-split={joining || undefined} className="workspace-main max-lg:contents">
          <section
            aria-label={t.documents.list}
            data-dragging={dragging || undefined}
            className="data-dragging:outline-brand-ink flex flex-col gap-3 p-4 -outline-offset-8 data-dragging:outline-3 data-dragging:outline-dashed sm:p-6"
          >
            <DocumentList store={store} documents={documents} ordered={joining} disabled={running} onAdd={add} />
            <p role="alert" className="text-danger font-medium empty:hidden">
              {error}
            </p>
          </section>
          {joining && <DocumentPreview store={store} documents={documents} engine={engine} />}
        </div>
        <div className="workspace-side max-lg:order-1">
          <DocumentSettings
            settings={settings}
            count={files.length}
            fromPdf={settings.output !== 'pdf' && files.some(({ format }) => format === 'pdf')}
            disabled={running}
            onChange={(change) => {
              setChosen((current) => ({ ...current, ...change }))
              // A new name needs no new work: it is used when the file is saved.
              if (change.name === undefined) store.settingsChanged()
            }}
          />
        </div>
        <div className="workspace-action max-lg:order-3">
          <DocumentPanel store={store} documents={documents} conversion={conversion} settings={settings} />
        </div>
      </div>
    </>
  )
}
