import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { useI18n } from '@/i18n/provider'
import { dragCrop, type Edits, type Handle, type Rect, type Size } from '../lib/edits'

const HANDLES: Handle[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']
const STEP = 0.01
const KEYS: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }

interface Props {
  draft: Edits
  /** Size on screen of the whole picture. */
  frame: Size
  /** Proportion to keep, in pixels. */
  ratio?: number
  onChange: (edits: Edits) => void
}

/** Rectangle that is moved and resized with the pointer, or with the arrow keys (Shift resizes). */
export function CropArea({ draft, frame, ratio, onChange }: Readonly<Props>) {
  const { t } = useI18n()
  const drag = useRef<{ x: number; y: number; crop: Rect }>(null)
  const proportion = ratio && (ratio * frame.height) / frame.width
  const { crop } = draft

  const start = (event: PointerEvent) => {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY, crop }
  }
  const move = (event: PointerEvent, handle: Handle) => {
    if (!drag.current) return
    const { x, y, crop: from } = drag.current
    onChange({ ...draft, crop: dragCrop(from, handle, (event.clientX - x) / frame.width, (event.clientY - y) / frame.height, proportion) })
  }
  const stop = () => {
    drag.current = null
  }
  const press = (event: KeyboardEvent) => {
    const step = KEYS[event.key]
    if (!step) return
    event.preventDefault()
    onChange({ ...draft, crop: dragCrop(crop, event.shiftKey ? 'se' : 'move', step[0], step[1], proportion) })
  }

  return (
    <div className="absolute touch-none" style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.width * 100}%`, height: `${crop.height * 100}%` }}>
      <button
        type="button"
        aria-label={t.images.crop.label}
        className="crop-grid absolute inset-0 size-full cursor-move"
        onKeyDown={press}
        onPointerDown={start}
        onPointerMove={(event) => move(event, 'move')}
        onPointerUp={stop}
        onPointerCancel={stop}
      />
      {HANDLES.map((handle) => (
        <span key={handle} data-handle={handle} className="crop-handle" onPointerDown={start} onPointerMove={(event) => move(event, handle)} onPointerUp={stop} onPointerCancel={stop} />
      ))}
    </div>
  )
}
