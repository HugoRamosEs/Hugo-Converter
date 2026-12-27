import { Segmented } from '@/components/segmented'
import { useI18n } from '@/i18n/provider'
import { fill } from '@/i18n/text'
import type { Source } from '@/lib/types'
import { BITRATES, DEFAULT_SETTINGS, FORMATS, HEIGHTS, type Settings } from '../lib/jobs'

const HEIGHT_NAMES: Record<number, string> = { 2160: '4K', 1440: '2K', 1080: 'Full HD', 720: 'HD' }

interface Props {
  source: Source
  settings: Settings
  /** Real heights of a single video; playlists show every option. */
  heights?: number[]
  disabled: boolean
  onChange: (change: Partial<Settings>) => void
}

export function QualityPicker({ source, settings, heights, disabled, onChange }: Readonly<Props>) {
  const { t } = useI18n()
  const text = t.quality
  const { format, bitrate, height } = settings
  const formats = source === 'youtube' ? FORMATS : FORMATS.filter((value) => value !== 'mp4')
  const largest = heights?.[0]
  // Odd sizes such as 818p count as the next standard step.
  const options = largest ? HEIGHTS.filter((option, index) => option <= largest || (HEIGHTS[index + 1] ?? 0) < largest) : HEIGHTS

  const select =
    format === 'mp3'
      ? {
          value: bitrate,
          options: BITRATES,
          label: (option: number) => (option === DEFAULT_SETTINGS.bitrate ? fill(text.recommended, { value: `${option} kbps` }) : `${option} kbps`),
          change: (value: number) => onChange({ bitrate: value }),
        }
      : {
          value: options.find((option) => option <= height) ?? options.at(-1),
          options,
          label: (option: number) => (HEIGHT_NAMES[option] ? `${option}p (${HEIGHT_NAMES[option]})` : `${option}p`),
          change: (value: number) => onChange({ height: value }),
        }

  return (
    <>
      <Segmented
        name="format"
        legend={text.format}
        options={formats.map((value) => ({ value, label: value.toUpperCase() }))}
        value={format}
        onChange={(value) => onChange({ format: value })}
        disabled={disabled}
      />
      <select
        name="quality"
        aria-label={text.quality}
        title={text[format]}
        className="select press h-12 w-full cursor-pointer pl-5 text-base font-semibold sm:w-60"
        disabled={disabled || format === 'm4a'}
        value={select.value}
        onChange={(event) => select.change(Number(event.target.value))}
      >
        {format === 'm4a' ? (
          <option value={select.value}>{text.best}</option>
        ) : (
          select.options.map((option) => (
            <option key={option} value={option}>
              {select.label(option)}
            </option>
          ))
        )}
      </select>
    </>
  )
}
