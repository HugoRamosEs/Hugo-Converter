import { FolderOpen, Pause, Play, ShieldCheck, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useI18n } from '@/i18n/provider'
import { FileButton } from './file-button'
import type { Side } from './scene'
import { Start } from './start'

/** Time that each drawing stays. */
const TURN = 3600
const REDUCED = '(prefers-reduced-motion: reduce)'

/** Something that the tool can do, with its own drawing. */
export interface Point {
  Icon: LucideIcon
  label: string
  from: Side
  to: Side
}

interface Props {
  text: { heading: string; about: string; choose: string; hint: string }
  points: readonly Point[]
  accept: string
  dragging: boolean
  error?: string
  onFiles: (files: File[]) => void
}

/** First screen of the tools that work with files. The drawing shows, in turns, all that can be done. */
export function FileStart({ text, points, accept, dragging, error, onFiles }: Readonly<Props>) {
  const { t } = useI18n()
  const [current, setCurrent] = useState(0)
  const [paused, setPaused] = useState(false)
  const still = paused || dragging

  useEffect(() => {
    if (still || matchMedia(REDUCED).matches) return
    const timer = setInterval(() => setCurrent((index) => (index + 1) % points.length), TURN)
    return () => clearInterval(timer)
  }, [still, points.length])

  // What was chosen stays until the turns are played again.
  const show = (index: number) => {
    setCurrent(index)
    setPaused(true)
  }

  const label = paused ? t.files.play : t.files.pause
  const Icon = paused ? Play : Pause
  return (
    <Start
      heading={text.heading}
      about={text.about}
      scene={points[current]!}
      control={
        <button type="button" onClick={() => setPaused(!paused)} aria-label={label} title={label} className="icon-button press text-brand-ink absolute right-2 bottom-2 motion-reduce:hidden">
          <Icon className="size-5 fill-current" aria-hidden="true" />
        </button>
      }
      dragging={dragging}
      note={
        <p className="flex items-start gap-2">
          <ShieldCheck className="text-brand-ink -ml-0.5 size-5 shrink-0" aria-hidden="true" />
          {t.files.private}
        </p>
      }
    >
      <ul className="-mx-2.5 mb-5 grid grid-cols-2 gap-1 short:mb-3">
        {points.map((point, index) => (
          <li key={point.label}>
            <button type="button" onClick={() => show(index)} aria-pressed={index === current} className="point">
              <point.Icon className="size-5 shrink-0" aria-hidden="true" />
              {point.label}
            </button>
          </li>
        ))}
      </ul>
      <FileButton accept={accept} onFiles={onFiles} className="button button-primary button-large press max-sm:w-full">
        <FolderOpen className="size-5" aria-hidden="true" />
        {text.choose}
      </FileButton>
      <p className="text-muted mt-3 text-sm pointer-coarse:hidden">{dragging ? t.files.drop : text.hint}</p>
      <p role="alert" className="text-danger mt-3 font-medium empty:hidden">
        {error}
      </p>
    </Start>
  )
}
