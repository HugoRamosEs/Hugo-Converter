import { BRANDS, BrandIcon } from '@/components/brand-icon'
import { useI18n } from '@/i18n/provider'
import { fill } from '@/i18n/text'
import type { Source } from '@/lib/types'
import { PlatformText } from './platform-text'

/** Start screen of each platform. It plays its entrance again when the platform changes. */
export function PlatformHero({ source }: Readonly<{ source: Source }>) {
  const { t } = useI18n()
  return (
    <div className="flex flex-col items-center">
      <span className="pop" style={{ color: BRANDS[source].color }}>
        <BrandIcon source={source} className="size-18 sm:size-24 short:size-12" />
      </span>
      <h1 className="rise mt-4 short:mt-2 text-[min(1.875rem,7vw)] leading-tight font-extrabold tracking-tight text-balance [--i:1] sm:mt-5 sm:text-[min(3rem,7vw)] short:text-3xl">
        <PlatformText source={source} textOf={(option) => fill(t.platforms.heading, { platform: BRANDS[option].name })} />
      </h1>
      <p className="rise text-base-content/80 mt-3 short:mt-1 text-base text-balance [--i:2] sm:text-lg">
        <PlatformText source={source} textOf={(option) => t.platforms[option].about} />
      </p>
    </div>
  )
}
