interface Props<T extends string> {
  name: string
  legend: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}

/** One choice among a few, with a thumb that slides to the active one. */
export function Segmented<T extends string>({ name, legend, options, value, onChange }: Readonly<Props<T>>) {
  const index = options.findIndex((option) => option.value === value)
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className="segmented">
        <span className="pointer-events-none absolute inset-[0.1875rem]" aria-hidden="true">
          <span className="segmented-thumb block" style={{ width: `${100 / options.length}%`, transform: `translateX(${index * 100}%)` }} />
        </span>
        {options.map((option) => (
          <label key={option.value}>
            <input type="radio" name={name} value={option.value} checked={option.value === value} onChange={() => onChange(option.value)} className="sr-only" />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
