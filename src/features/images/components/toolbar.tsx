import { Crop, Eraser, FlipHorizontal2, FlipVertical2, RotateCcw, RotateCw, Undo2 } from 'lucide-react'
import { useI18n } from '@/i18n/provider'
import { flip, isEdited, NO_EDITS, turn, type Edits } from '../lib/edits'

interface Props {
  edits: Edits
  disabled: boolean
  onChange: (edits: Edits) => void
  onCrop: () => void
}

export function Toolbar({ edits, disabled, onChange, onCrop }: Readonly<Props>) {
  const { t } = useI18n()
  const text = t.images.tools
  const actions = [
    { label: text.crop, Icon: Crop, run: onCrop },
    { label: text.left, Icon: RotateCcw, run: () => onChange(turn(edits, -1)) },
    { label: text.right, Icon: RotateCw, run: () => onChange(turn(edits, 1)) },
    { label: text.flipX, Icon: FlipVertical2, run: () => onChange(flip(edits, 'x')) },
    { label: text.flipY, Icon: FlipHorizontal2, run: () => onChange(flip(edits, 'y')) },
    { label: text.cutout, Icon: Eraser, run: () => onChange({ ...edits, cutout: !edits.cutout }), pressed: edits.cutout },
    { label: text.reset, Icon: Undo2, run: () => onChange(NO_EDITS), unavailable: !isEdited(edits) },
  ]
  return (
    <div className="bg-paper border-line grid grid-cols-4 border-t p-1.5 sm:flex lg:order-first lg:gap-1 lg:border-t-0 lg:border-b lg:px-4">
      {actions.map(({ label, Icon, run, pressed, unavailable }) => (
        <button key={label} type="button" onClick={run} disabled={disabled || unavailable} aria-pressed={pressed} className="tool-button press">
          <Icon className="size-5 shrink-0" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  )
}
