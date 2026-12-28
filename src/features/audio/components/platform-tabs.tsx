import type { ReactNode } from 'react'
import { BRANDS, BrandIcon, SOURCES } from '@/components/brand-icon'
import { useI18n } from '@/i18n/provider'
import type { Source } from '@/lib/types'

interface TabsProps {
  source: Source
  onChange: (source: Source) => void
}

/** Index tabs on top of the start card. */
export function PlatformTabs({ source, onChange }: Readonly<TabsProps>) {
  const { t } = useI18n()
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{t.platforms.legend}</legend>
      <div className="index-tabs">
        {SOURCES.map((value) => (
          <label key={value} className="index-tab">
            <input
              type="radio"
              name="platform"
              value={value}
              checked={value === source}
              onChange={({ target }) => {
                onChange(value)
                target.parentElement!.scrollIntoView({ block: 'nearest', inline: 'nearest' })
              }}
              className="sr-only"
            />
            <BrandIcon source={value} className="size-5" />
            <span className={value === source ? '' : 'max-sm:sr-only'}>{BRANDS[value].name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Text of one platform. The hidden ones keep room for the longest, so nothing moves. It only fades on a change, never while the page loads. */
export function PlatformText({ source, textOf }: Readonly<{ source: Source; textOf: (source: Source) => ReactNode }>) {
  return (
    <span className="grid *:[grid-area:1/1]">
      {SOURCES.map((value) => (
        <span key={value} className={value === source ? 'transition-opacity duration-200' : 'invisible opacity-0'} aria-hidden={value !== source}>
          {textOf(value)}
        </span>
      ))}
    </span>
  )
}
