'use client'

import { useState, useSyncExternalStore } from 'react'
import { FileStart } from '@/components/file-start'
import { Field, type Mode } from '@/components/start'
import { useFiles } from '@/components/use-files'
import { useI18n } from '@/i18n/provider'
import { DocumentStore, EMPTY, isReady } from '../lib/document-store'
import { ACCEPTED, actionFor, isDocument, isWord, suggested, type Settings } from '../lib/plan'
import { DocumentList } from './document-list'
import { DocumentPanel } from './document-panel'
import { DocumentSettings } from './document-settings'

const SCENES = {
  pdf: { from: { label: 'DOCX', art: 'text' }, to: { label: 'PDF', art: 'text' } },
  word: { from: { label: 'PDF', art: 'text' }, to: { label: 'DOCX', art: 'text' } },
  join: { from: { label: 'DOCX + PDF', art: 'parts' }, to: { label: 'PDF', art: 'text' } },
  protect: { from: { label: 'PDF', art: 'text' }, to: { label: 'PDF', art: 'lock' } },
} satisfies Record<string, Pick<Mode<string>, 'from' | 'to'>>

type Task = keyof typeof SCENES
const TASKS = Object.keys(SCENES) as Task[]

/** Settings that each task asks for. The rest follows the files. */
const CHOICES: Record<Task, Partial<Settings>> = {
  pdf: { output: 'pdf', join: false },
  word: { output: 'docx', join: false },
  join: { output: 'pdf', join: true },
  protect: { protect: true, join: false },
}

export function Documents() {
  const { t } = useI18n()
  const [store] = useState(() => new DocumentStore())
  const { documents, conversion } = useSyncExternalStore(store.subscribe, store.get, () => EMPTY)
  const [task, setTask] = useState<Task>('pdf')
  /** Only what the person chose. The rest follows the files. */
  const [chosen, setChosen] = useState<Partial<Settings>>({})
  const [rejected, setRejected] = useState(false)

  const add = (files: File[]) => {
    const accepted = files.filter(isDocument)
    setRejected(!accepted.length)
    if (!documents.length) setChosen(task === 'protect' ? { ...CHOICES.protect, output: accepted.every(isWord) ? 'docx' : 'pdf' } : CHOICES[task])
    if (accepted.length) void store.add(accepted)
  }
  const dragging = useFiles(add)

  const error = rejected ? t.files.unsupported : undefined
  if (!documents.length) {
    const modes = TASKS.map((value) => {
      const { name, ...text } = t.documents.modes[value]
      return { ...SCENES[value], ...text, value, label: name }
    })
    return (
      <>
        <Field size="full" />
        <FileStart name="document-task" text={t.documents} modes={modes} value={task} onChange={setTask} accept={ACCEPTED} dragging={dragging} error={error} onFiles={add} />
      </>
    )
  }

  const files = documents.filter(isReady).map(({ info }) => info)
  const settings = { ...suggested(files.map(({ format }) => format)), ...chosen }
  const running = conversion?.status === 'running'
  return (
    <>
      <Field size="none" />
      <div className="workspace">
        <section
          aria-label={t.documents.list}
          data-dragging={dragging || undefined}
          className="workspace-main data-dragging:outline-brand-ink flex flex-col gap-3 p-4 -outline-offset-8 data-dragging:outline-3 data-dragging:outline-dashed sm:p-8"
        >
          <DocumentList store={store} documents={documents} ordered={actionFor(files, settings) === 'join'} disabled={running} onAdd={add} />
          <p role="alert" className="text-danger font-medium empty:hidden">
            {error}
          </p>
        </section>
        <div className="workspace-side">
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
        <div className="workspace-action">
          <DocumentPanel store={store} documents={documents} conversion={conversion} settings={settings} />
        </div>
      </div>
    </>
  )
}
