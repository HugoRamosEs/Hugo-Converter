import { SOURCES } from '@/components/brand-icon'
import type { Source } from '@/lib/types'

interface Props {
  source: Source
  textOf: (source: Source) => string
}

/** Text of one platform. The hidden ones keep room for the longest, so nothing moves between platforms. */
export function PlatformText({ source, textOf }: Readonly<Props>) {
  return (
    <span className="grid *:[grid-area:1/1]">
      {SOURCES.map((option) => (
        <span key={option} className={option === source ? undefined : 'invisible'} aria-hidden={option !== source}>
          {textOf(option)}
        </span>
      ))}
    </span>
  )
}
