import { Check, X } from 'lucide-react'
import { useI18n } from '@/i18n/provider'
import { fill } from '@/i18n/text'
import { centredCrop, frameOf, type Edits, type Size } from '../lib/edits'

export type Ratio = 'free' | 'original' | '1:1' | '4:3' | '3:4' | '3:2' | '16:9' | '9:16'
const RATIOS: Ratio[] = ['free', 'original', '1:1', '4:3', '3:4', '3:2', '16:9', '9:16']

/** Proportion of width to height, or undefined when the area is free. */
export function ratioOf(ratio: Ratio, frame: Size): number | undefined {
  if (ratio === 'free') return undefined
  if (ratio === 'original') return frame.width / frame.height
  const [width, height] = ratio.split(':').map(Number) as [number, number]
  return width / height
}

interface Props {
  draft: Edits
  ratio: Ratio
  size: Size
  onRatio: (ratio: Ratio) => void
  onChange: (edits: Edits) => void
  onCancel: () => void
  onDone: () => void
}

/** Proportions and angle, shown while cropping instead of the other tools. */
export function CropTools({ draft, ratio, size, onRatio, onChange, onCancel, onDone }: Readonly<Props>) {
  const { t } = useI18n()
  const text = t.images.crop

  const choose = (next: Ratio) => {
    const frame = frameOf(draft, size)
    const proportion = ratioOf(next, frame)
    onRatio(next)
    if (proportion) onChange({ ...draft, crop: centredCrop((proportion * frame.height) / frame.width) })
  }

  return (
    <div className="bg-paper border-line appear flex flex-col gap-3 border-y p-3 lg:order-first lg:border-t-0 lg:px-5">
      <fieldset className="strip -mx-3 -my-1 flex gap-2 px-3 py-1">
        <legend className="sr-only">{text.ratio}</legend>
        {RATIOS.map((option) => (
          <label key={option} className="choice press shrink-0 grow px-3.5">
            <input type="radio" name="ratio" value={option} checked={option === ratio} onChange={() => choose(option)} className="sr-only" />
            {option === 'free' || option === 'original' ? text[option] : option}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <label className="flex min-w-52 grow items-center gap-3 text-sm font-semibold">
          {text.tilt}
          <input type="range" min={-45} max={45} step={0.5} value={draft.tilt} onChange={(event) => onChange({ ...draft, tilt: Number(event.target.value) })} className="slider grow" />
          <output className="w-11 text-right tabular-nums">{fill(text.degrees, { value: draft.tilt })}</output>
        </label>
        <div className="flex grow gap-2 *:grow sm:grow-0">
          <button type="button" onClick={onCancel} className="button press">
            <X className="size-4" aria-hidden="true" />
            {text.cancel}
          </button>
          <button type="button" onClick={onDone} className="button button-primary press">
            <Check className="size-4" aria-hidden="true" />
            {text.done}
          </button>
        </div>
      </div>
    </div>
  )
}
