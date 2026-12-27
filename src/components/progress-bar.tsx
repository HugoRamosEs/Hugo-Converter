interface Props {
  /** From 0 to 1. */
  value: number
  label: string
  /** Read aloud instead of the percentage. */
  valueText?: string
  className: string
}

/** Screen readers get the native element. The visible bar is separate, so it moves without layout work. */
export function ProgressBar({ value, label, valueText, className }: Readonly<Props>) {
  return (
    <span className={`block overflow-hidden ${className}`}>
      <progress className="sr-only" value={value} aria-label={label} aria-valuetext={valueText} />
      <span
        className="bg-primary block h-full rounded-[inherit] transition-transform duration-300 ease-linear"
        style={{ transform: `translateX(${value * 100 - 100}%)` }}
        aria-hidden="true"
      />
    </span>
  )
}
