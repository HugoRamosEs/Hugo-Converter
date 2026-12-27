'use client'

import { Crop, Eraser, Feather, RefreshCw, Scaling } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { FileStart, type Point } from '@/components/file-start'
import { Field } from '@/components/start'
import { useFiles } from '@/components/use-files'
import { WorkTitle } from '@/components/work-title'
import { useI18n } from '@/i18n/provider'
import type { Edits } from '../lib/edits'
import { EMPTY, ImageStore } from '../lib/image-store'
import { DEFAULT_SETTINGS, hasTransparency, type Settings } from '../lib/output'
import { ACCEPTED, isImage, ownFormat } from '../lib/readable'
import { ConvertPanel } from './convert-panel'
import { CropTools, type Ratio } from './crop-tools'
import { Filmstrip } from './filmstrip'
import { SettingsPanel } from './settings-panel'
import { Toolbar } from './toolbar'
import { Viewer } from './viewer'

const POINTS = [
  { name: 'convert', Icon: RefreshCw, from: { label: 'PNG', art: 'photo' }, to: { label: 'WebP', art: 'photoAfter' } },
  { name: 'resize', Icon: Scaling, from: { label: '100%', art: 'photo' }, to: { label: '50%', art: 'smaller' } },
  { name: 'crop', Icon: Crop, from: { label: '16:9', art: 'photo' }, to: { label: '1:1', art: 'cropped' } },
  { name: 'cutout', Icon: Eraser, from: { label: 'JPG', art: 'person' }, to: { label: 'PNG', art: 'cutout' } },
  { name: 'compress', Icon: Feather, from: { label: '9 MB', art: 'photo' }, to: { label: '2 MB', art: 'photoAfter' } },
] as const satisfies (Omit<Point, 'label'> & { name: string })[]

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

  const startCrop = (edits: Edits) => {
    setRatio('free')
    setDraft(edits)
  }

  const add = (files: File[]) => {
    const images = files.filter(isImage)
    setRejected(!images.length)
    if (!images.length) return
    setDraft(undefined)
    if (!pictures.length) change({ ...DEFAULT_SETTINGS, format: ownFormat(images[0]!) })
    void store.add(images)
  }
  const dragging = useFiles(add)

  const active = pictures.find(({ id }) => id === activeId)
  const error = rejected ? t.files.unsupported : undefined
  if (!active) {
    return (
      <>
        <Field size="full" />
        <FileStart text={t.images} points={POINTS.map((point) => ({ ...point, label: t.images.points[point.name] }))} accept={ACCEPTED} dragging={dragging} error={error} onFiles={add} />
      </>
    )
  }

  const edit = (edits: Edits) => {
    // Without transparency, removing the background would only paint it white.
    if (edits.cutout && !active.edits.cutout && !hasTransparency(settings.format)) change({ format: 'png' })
    store.edit(active.id, edits)
  }
  const running = conversion?.status === 'running'
  const alert = error ?? (cutError && t.errors[cutError])

  return (
    <>
      <Field size="none" />
      <WorkTitle>{t.images.heading}</WorkTitle>
      <div className="workspace">
      <section aria-label={t.images.editor} className="workspace-main flex min-w-0 flex-col">
        <Viewer picture={active} draft={draft} ratio={ratio} onDraft={setDraft} dragging={dragging} cutting={cutting?.ids.includes(active.id) ? cutting.progress : undefined} />
        <p role="alert" className="text-danger px-4 py-2 text-center font-medium text-balance empty:hidden">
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
          <Toolbar edits={active.edits} disabled={!active.opened || running} onChange={edit} onCrop={() => startCrop(active.edits)} />
        )}
        {!draft && (
          <Filmstrip
            pictures={pictures}
            activeId={active.id}
            disabled={running}
            onSelect={(id) => store.select(id)}
            onRemove={(id) => store.remove(id)}
            onAdd={add}
            onClear={() => store.clear()}
            onApplyAll={() => store.editAll(active.edits)}
          />
        )}
      </section>

      <div className="workspace-side">
        <SettingsPanel settings={settings} picture={active} disabled={running} onChange={change} />
      </div>
      <div className="workspace-action">
        <ConvertPanel store={store} pictures={pictures} conversion={conversion} settings={settings} disabled={Boolean(cutting || draft)} />
      </div>
    </div>
    </>
  )
}
