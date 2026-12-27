import type { ReactNode } from 'react'
import { Scene, type Side } from './scene'

export interface Mode<T extends string> {
  value: T
  label: string
  icon?: ReactNode
  heading: string
  about: string
  /** What the drawing shows before and after. */
  from: Side
  to: Side
}

interface Props<T extends string> {
  name: string
  legend: string
  modes: readonly Mode<T>[]
  value: T
  onChange: (value: T) => void
  dragging?: boolean
  /** Small text under the card. */
  note: ReactNode
  /** What starts the work: a button or a field. */
  children: ReactNode
}

/** First screen of every tool: a card with index tabs that choose what to do. */
export function Start<T extends string>({ name, legend, modes, value, onChange, dragging, note, children }: Readonly<Props<T>>) {
  const current = modes.find((mode) => mode.value === value)!
  return (
    <div className="mx-auto my-auto w-full max-w-6xl px-3 py-6 sm:px-6 sm:py-10 short:pt-3 short:pb-10">
      <fieldset className="min-w-0">
        <legend className="sr-only">{legend}</legend>
        <div className="index-tabs">
          {modes.map((mode) => (
            <label key={mode.value} className="index-tab">
              <input
                type="radio"
                name={name}
                value={mode.value}
                checked={mode.value === value}
                onChange={({ target }) => {
                  onChange(mode.value)
                  target.parentElement!.scrollIntoView({ block: 'nearest', inline: 'nearest' })
                }}
                className="sr-only"
              />
              {mode.icon}
              {mode.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div data-dragging={dragging || undefined} className="start-card md:grid-cols-[1.2fr_1fr]">
        <div className="flex min-w-0 flex-col justify-center px-5 py-8 sm:px-10 sm:py-14 lg:px-16 short:py-6">
          <h1 className="text-[min(2rem,8.2vw)] leading-[1.08] font-extrabold tracking-tight md:text-4xl lg:text-5xl lg:leading-[1.05] short:text-2xl">
            <StableText modes={modes} value={value} textOf={({ heading }) => heading} />
          </h1>
          <p className="text-muted mt-3 text-base text-pretty sm:mt-4 sm:text-lg short:mt-1">
            <StableText modes={modes} value={value} textOf={({ about }) => about} />
          </p>
          <div className="mt-6 sm:mt-8 short:mt-4">{children}</div>
        </div>
        <Scene key={value} from={current.from} to={current.to} />
      </div>
      <div className="text-muted mt-4 px-2 text-sm text-pretty">{note}</div>
    </div>
  )
}

interface StableTextProps<T extends string> {
  modes: readonly Mode<T>[]
  value: T
  textOf: (mode: Mode<T>) => string
}

/** Text of one mode. The hidden ones keep room for the longest, so nothing moves between modes. */
function StableText<T extends string>({ modes, value, textOf }: Readonly<StableTextProps<T>>) {
  return (
    <span className="grid *:[grid-area:1/1]">
      {modes.map((mode) => (
        <span key={mode.value} className={mode.value === value ? 'appear' : 'invisible'} aria-hidden={mode.value !== value}>
          {textOf(mode)}
        </span>
      ))}
    </span>
  )
}

/** Colour behind the start card. It slides away when the work begins, or leaves a band for the link. */
export const Field = ({ size }: Readonly<{ size: 'full' | 'band' | 'none' }>) => <div className="field" data-size={size} aria-hidden="true" />
