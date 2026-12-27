import { useEffect, useRef, useState } from 'react'
import { ProgressBar } from '@/components/progress-bar'
import { useI18n } from '@/i18n/provider'
import { editedSize, frameOf, FULL, type Edits, type Size } from '../lib/edits'
import type { Picture } from '../lib/image-store'
import { CropArea } from './crop-area'
import { ratioOf, type Ratio } from './crop-tools'

const LARGEST_ZOOM = 3

interface Props {
  picture: Picture
  draft?: Edits
  /** Proportion that the crop area keeps. */
  ratio: Ratio
  onDraft: (edits: Edits) => void
  dragging: boolean
  /** Progress of the background removal, only while it works on this picture. */
  cutting?: number
}

/** Shows the picture with its edits. The browser draws them with a transform, so they are instant. */
export function Viewer({ picture, draft, ratio, onDraft, dragging, cutting }: Readonly<Props>) {
  const { t } = useI18n()
  const { opened, error } = picture
  return (
    <div data-dragging={dragging || undefined} className="data-dragging:outline-brand-ink relative h-[46dvh] min-h-60 shrink-0 -outline-offset-8 data-dragging:outline-3 data-dragging:outline-dashed lg:min-h-0 lg:shrink lg:grow short:h-[70dvh] short:min-h-48">
      {opened && <Stage picture={picture} opened={opened} draft={draft} ratio={ratio} onDraft={onDraft} />}
      {!opened && (
        <p className={`grid h-full place-items-center px-6 text-center font-medium text-balance ${error ? 'text-danger' : 'text-muted'}`}>{error ? t.errors[error] : t.images.opening}</p>
      )}
      {cutting !== undefined && (
        <output className="bg-paper appear absolute shadow-lg rounded-xl inset-x-4 bottom-4 mx-auto block max-w-sm p-4 text-center font-semibold">
          {cutting > 0 && cutting < 1 ? t.images.loadingModel : t.images.cutting}
          <ProgressBar value={cutting || 1} label={t.files.progress} className={`bg-sunken mt-3 h-2 rounded-full ${cutting > 0 && cutting < 1 ? '' : 'placeholder-block'}`} />
        </output>
      )}
    </div>
  )
}

interface StageProps {
  picture: Picture
  opened: NonNullable<Picture['opened']>
  draft?: Edits
  ratio: Ratio
  onDraft: (edits: Edits) => void
}

function Stage({ picture: { file, edits: saved, cutout }, opened: { size, url }, draft, ratio, onDraft }: Readonly<StageProps>) {
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState<Size>()

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setRoom(entry!.contentRect))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  const edits = draft ?? saved
  const crop = draft ? FULL : edits.crop
  const frame = frameOf(edits, size)
  const shown = draft ? frame : editedSize(edits, size)
  const zoom = room ? Math.min(room.width / shown.width, room.height / shown.height, LARGEST_ZOOM) : 0
  const position = {
    left: (0.5 - crop.x) * frame.width * zoom,
    top: (0.5 - crop.y) * frame.height * zoom,
    width: size.width * zoom,
    height: size.height * zoom,
    transform: `translate(-50%, -50%) rotate(${edits.tilt}deg) scale(${edits.flipX ? -1 : 1}, ${edits.flipY ? -1 : 1}) rotate(${edits.quarter * 90}deg)`,
  }

  return (
    <div className="absolute inset-4 sm:inset-8">
      <div ref={box} className="grid size-full place-items-center">
        {zoom > 0 && (
          <div className="relative" style={{ width: shown.width * zoom, height: shown.height * zoom }}>
            <div className="checker absolute inset-0 overflow-hidden shadow-[0_2px_14px_rgb(16_20_30/0.22)]">
              <img src={edits.cutout && cutout ? cutout.url : url} alt={file.name} draggable={false} className="absolute max-w-none" style={position} />
              {draft && <CropShade edits={draft} />}
            </div>
            {draft && <CropArea draft={draft} frame={{ width: frame.width * zoom, height: frame.height * zoom }} ratio={ratioOf(ratio, frame)} onChange={onDraft} />}
          </div>
        )}
      </div>
    </div>
  )
}

const percent = (value: number) => `${value * 100}%`

function CropShade({ edits: { crop } }: Readonly<{ edits: Edits }>) {
  return (
    <span
      aria-hidden="true"
      className="absolute shadow-[0_0_0_200rem_rgb(0_0_0/0.55)]"
      style={{ left: percent(crop.x), top: percent(crop.y), width: percent(crop.width), height: percent(crop.height) }}
    />
  )
}
