'use client'

import { useState, useSyncExternalStore } from 'react'
import { FileStart } from '@/components/file-start'
import { useFiles } from '@/components/use-files'
import { useI18n } from '@/i18n/provider'
import type { Edits } from '../lib/edits'
import { EMPTY, ImageStore } from '../lib/image-store'
import { DEFAULT_SETTINGS, hasTransparency, type Settings } from '../lib/output'
import { ACCEPTED, isImage, suggestedFormat } from '../lib/readable'
import { ConvertPanel } from './convert-panel'
import { CropTools, type Ratio } from './crop-tools'
import { Filmstrip } from './filmstrip'
import { SettingsPanel } from './settings-panel'
import { Toolbar } from './toolbar'
import { Viewer } from './viewer'

export function Images() {
  const { t } = useI18n()
  const [store] = useState(() => new ImageStore())
  const { pictures, activeId, cutting, cutError, conversion } = useSyncExternalStore(store.subscribe, store.get, () => EMPTY)
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  /** Edits being tried in the crop tool, applied only at the end. */
  const [draft, setDraft] = useState<Edits>()
  const [ratio, setRatio] = useState<Ratio>('free')
  const [rejected, setRejected] = useState(false)

  const change = (next: Partial<Settings>) => {
    setSettings((current) => ({ ...current, ...next }))
    store.settingsChanged()
  }

  const add = (files: File[]) => {
    const images = files.filter(isImage)
    setRejected(!images.length)
    if (!images.length) return
    setDraft(undefined)
    if (!pictures.length) change({ format: suggestedFormat(images[0]!) })
    void store.add(images)
  }
  const dragging = useFiles(add)

  const active = pictures.find(({ id }) => id === activeId)
  const error = rejected ? t.files.unsupported : undefined
  if (!active) {
    return <FileStart text={t.images} sheets={['JPG', 'PNG', 'WebP']} accept={ACCEPTED} dragging={dragging} error={error} onFiles={add} />
  }

  const edit = (edits: Edits) => {
    // Without transparency, removing the background would only paint it white.
    if (edits.cutout && !active.edits.cutout && !hasTransparency(settings.format)) change({ format: 'png' })
    store.edit(active.id, edits)
  }
  const running = conversion?.status === 'running'
  const alert = error ?? (cutError && t.errors[cutError])

  return (
    <div className="mx-auto grid w-full max-w-7xl grow content-start gap-4 pt-4 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-5 lg:pt-5">
      <section aria-label={t.images.editor} className="flex min-w-0 flex-col gap-3">
        <Viewer picture={active} draft={draft} ratio={ratio} onDraft={setDraft} dragging={dragging} cutting={cutting?.ids.includes(active.id) ? cutting.progress : undefined} />
        <p role="alert" className="text-error text-center font-medium text-balance empty:hidden">
          {alert}
        </p>
        {draft && active.opened ? (
          <CropTools
            draft={draft}
            ratio={ratio}
            size={active.opened.size}
            onRatio={setRatio}
            onChange={setDraft}
            onCancel={() => setDraft(undefined)}
            onDone={() => {
              edit(draft)
              setDraft(undefined)
            }}
          />
        ) : (
          <Toolbar edits={active.edits} disabled={!active.opened || running} onChange={edit} onCrop={() => {
              setRatio('free')
              setDraft(active.edits)
            }} />
        )}
        {!draft && (
          <Filmstrip
            pictures={pictures}
            activeId={active.id}
            disabled={running}
            onSelect={(id) => store.select(id)}
            onRemove={(id) => store.remove(id)}
            onAdd={add}
            onApplyAll={() => store.editAll(active.edits)}
          />
        )}
      </section>

      <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4 lg:self-start">
        <SettingsPanel settings={settings} picture={active} disabled={running} onChange={change} />
        <div className="sticky bottom-[calc(var(--bar)+0.5rem)] z-10 max-lg:fade-under lg:static">
          <ConvertPanel store={store} pictures={pictures} conversion={conversion} settings={settings} disabled={Boolean(cutting || draft)} />
        </div>
      </aside>
    </div>
  )
}
