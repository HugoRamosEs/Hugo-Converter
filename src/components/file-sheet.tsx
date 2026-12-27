import type { ReactNode } from 'react'

const LARGEST_TEXT = 60
const TEXT_WIDTH = 200
/** Usual width of a letter, compared with its height. */
const LETTER = 0.79

interface Props {
  label: string
  /** The filled sheet is the finished one. */
  filled?: boolean
  className?: string
  /** Drawing above the name, in an area of 196 × 124 that starts at 22, 84. */
  children?: ReactNode
}

/** Sheet of paper with a folded corner that names a format. The mark of the app. */
export function FileSheet({ label, filled = true, className, children }: Readonly<Props>) {
  return (
    <svg viewBox="-1 -1 242 302" aria-hidden="true" className={`${filled ? 'text-on-brand' : 'text-brand-ink'} ${className}`}>
      <path d="M20 0h152l68 68v212a20 20 0 0 1-20 20H20a20 20 0 0 1-20-20V20A20 20 0 0 1 20 0Z" className={filled ? 'fill-brand' : 'fill-paper stroke-line stroke-2'} />
      <path d="M172 0v48a20 20 0 0 0 20 20h48Z" fill="currentColor" opacity={filled ? 0.35 : 0.2} />
      {children}
      <text x="20" y="274" fill="currentColor" fontSize={Math.min(LARGEST_TEXT, TEXT_WIDTH / (label.length * LETTER))} className="font-black font-stretch-expanded">
        {label}
      </text>
    </svg>
  )
}
