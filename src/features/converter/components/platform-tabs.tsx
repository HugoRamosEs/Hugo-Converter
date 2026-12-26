import { BRANDS, BrandIcon } from '@/components/brand-icon'
import { Segmented } from '@/components/segmented'
import { useI18n } from '@/i18n/provider'
import type { Source } from '@/lib/types'

const SOURCES = Object.keys(BRANDS) as Source[]

interface Props {
  value: Source
  onChange: (source: Source) => void
  disabled: boolean
}

export function PlatformTabs({ value, onChange, disabled }: Readonly<Props>) {
  const { t } = useI18n()
  const options = SOURCES.map((source) => ({
    value: source,
    label: BRANDS[source].name,
    icon: (
      <span style={{ color: BRANDS[source].color }} className="max-[22rem]:hidden">
        <BrandIcon source={source} className="size-4 sm:size-5" />
      </span>
    ),
  }))
  return <Segmented name="platform" legend={t.platforms.legend} options={options} value={value} onChange={onChange} disabled={disabled} />
}
