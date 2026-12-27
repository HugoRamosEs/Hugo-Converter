import { Music } from 'lucide-react'
import { useState } from 'react'

interface Props {
  src?: string
  /** Shows the full 16:9 frame of a video instead of a square. */
  wide?: boolean
  className?: string
}

export function Cover({ src, wide, className = '' }: Readonly<Props>) {
  const [failed, setFailed] = useState<string>()
  if (!src || src === failed) {
    return (
      <span className={`bg-base-300 text-base-content/60 grid shrink-0 place-items-center ${className}`}>
        <Music className="size-2/5 max-h-12" aria-hidden="true" />
      </span>
    )
  }
  return (
    <span className={`bg-base-300 shrink-0 overflow-hidden ${className}`}>
      <img
        src={src}
        alt=""
        // The page only accepts files from other sites when they allow it, see next.config.ts.
        crossOrigin="anonymous"
        onError={() => setFailed(src)}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        // Zooms past the black bars of YouTube thumbnails.
        className={`size-full object-cover ${!wide && src.includes('ytimg.com') ? 'scale-[1.34]' : ''}`}
      />
    </span>
  )
}
