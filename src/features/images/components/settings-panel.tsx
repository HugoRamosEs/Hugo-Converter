import { Link2, Unlink2 } from 'lucide-react'
import { Segmented } from '@/components/segmented'
import { useI18n } from '@/i18n/provider'
import { fill } from '@/i18n/text'
import { editedSize, type Size } from '../lib/edits'
import type { Picture } from '../lib/image-store'
import { FORMATS, isLossy, labelOf, MAX_SIDE, QUALITIES, targetSize, type Settings } from '../lib/output'

interface Props {
  settings: Settings
  picture: Picture
  disabled: boolean
  onChange: (change: Partial<Settings>) => void
}

/** Choices shared by every picture: format, size and compression. */
export function SettingsPanel({ settings, picture, disabled, onChange }: Readonly<Props>) {
  const { t } = useI18n()
  const text = t.images
  const { format, quality } = settings
  const size = picture.opened && editedSize(picture.edits, picture.opened.size)
  return (
    <fieldset disabled={disabled} className="card-surface flex flex-col gap-6 p-4 transition-opacity disabled:opacity-60 sm:p-5">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 font-bold">{text.format}</legend>
        <div className="grid grid-cols-4 gap-2">
          {FORMATS.map((option) => (
            <label key={option} className="choice press text-sm">
              <input type="radio" name="image-format" value={option} checked={option === format} onChange={() => onChange({ format: option })} className="sr-only" />
              {labelOf(option)}
            </label>
          ))}
        </div>
        <p className="text-base-content/75 text-sm text-pretty">{text.formats[format]}</p>
      </fieldset>

      {format !== 'ico' && <SizeSettings settings={settings} size={size} onChange={onChange} />}

      {isLossy(format) && (
        <div className="flex flex-col gap-3">
          <p className="font-bold" aria-hidden="true">
            {text.quality}
          </p>
          <Segmented name="image-quality" legend={text.quality} options={QUALITIES.map((value) => ({ value, label: text.qualities[value] }))} value={quality} onChange={(value) => onChange({ quality: value })} compact />
          <p className="text-base-content/75 text-sm text-pretty">{text.qualityHints[quality]}</p>
        </div>
      )}
    </fieldset>
  )
}

type SizeProps = Pick<Props, 'settings' | 'onChange'> & { size?: Size }

function SizeSettings({ settings, size, onChange }: Readonly<SizeProps>) {
  const { t } = useI18n()
  const text = t.images
  const { resize, percent, keepRatio } = settings
  const target = size && targetSize(size, settings)

  // With the proportion locked, the other side is left empty so it follows this one.
  const changeSide = (side: 'width' | 'height', value: number) => {
    const other = side === 'width' ? 'height' : 'width'
    onChange({ [side]: value || undefined, [other]: keepRatio ? undefined : target?.[other] })
  }
  const Lock = keepRatio ? Link2 : Unlink2

  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-bold" aria-hidden="true">
          {text.size}
        </span>
        <output className="text-base-content/80 text-sm tabular-nums">{target && fill(text.result, { ...target })}</output>
      </p>
      <Segmented
        name="image-resize"
        legend={text.size}
        options={(['original', 'percent', 'pixels'] as const).map((value) => ({ value, label: text.resize[value] }))}
        value={resize}
        onChange={(value) => onChange({ resize: value })}
        compact
      />
      {resize === 'percent' && (
        <div className="appear flex items-center gap-4">
          <input type="range" min={5} max={200} step={5} value={percent} aria-label={text.percent} onChange={(event) => onChange({ percent: Number(event.target.value) })} className="range range-primary range-sm grow" />
          <output className="w-12 text-right font-semibold tabular-nums">{percent}%</output>
        </div>
      )}
      {resize === 'pixels' && (
        <div className="appear flex items-end gap-2">
          <SideField label={text.width} value={settings.width ?? target?.width} onChange={(value) => changeSide('width', value)} />
          <button
            type="button"
            aria-pressed={keepRatio}
            aria-label={text.keepRatio}
            title={text.keepRatio}
            onClick={() => onChange(keepRatio ? { ...target, keepRatio: false } : { height: undefined, keepRatio: true })}
            className="icon-button press aria-pressed:text-brand shrink-0"
          >
            <Lock className="size-5" aria-hidden="true" />
          </button>
          <SideField label={text.height} value={settings.height ?? target?.height} onChange={(value) => changeSide('height', value)} />
        </div>
      )}
    </div>
  )
}

function SideField({ label, value, onChange }: Readonly<{ label: string; value?: number; onChange: (value: number) => void }>) {
  return (
    <label className="min-w-0 grow text-sm font-medium">
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_SIDE}
        value={value ?? ''}
        onChange={(event) => onChange(Math.min(Math.round(Number(event.target.value)), MAX_SIDE))}
        className="text-field mt-1.5 tabular-nums"
      />
    </label>
  )
}
