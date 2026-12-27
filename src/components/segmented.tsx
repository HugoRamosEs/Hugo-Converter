import type { ReactNode } from 'react'

interface Props<T extends string> {
  name: string
  legend: string
  options: readonly { value: T; label: string; icon?: ReactNode }[]
  value: T
  onChange: (value: T) => void
  disabled?: boolean
  className?: string
  /** Smaller text, for narrow panels. */
  compact?: boolean
}

/** One choice among a few, with a thumb that slides to the active one. */
export function Segmented<T extends string>({ name, legend, options, value, onChange, disabled, className = '', compact }: Readonly<Props<T>>) {
  const index = options.findIndex((option) => option.value === value)
  return (
    <fieldset disabled={disabled} className={`min-w-0 transition-opacity disabled:opacity-60 ${className}`}>
      <legend className="sr-only">{legend}</legend>
      <div className="bg-base-content/8 relative grid h-12 auto-cols-fr grid-flow-col rounded-full p-1">
        <span className="pointer-events-none absolute inset-1" aria-hidden="true">
          <span
            style={{ width: `${100 / options.length}%`, transform: `translateX(${index * 100}%)` }}
            className="bg-thumb ease-spring block h-full rounded-full shadow-sm transition-transform duration-400 motion-reduce:transition-none"
          />
        </span>
        {options.map((option) => (
          <label
            key={option.value}
            className={`press text-base-content/75 hover:text-base-content has-checked:text-base-content has-focus-visible:outline-base-content relative flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-1 text-sm font-semibold has-focus-visible:outline-2 ${compact ? '' : 'sm:gap-2 sm:px-5 sm:text-base'}`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.icon}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
