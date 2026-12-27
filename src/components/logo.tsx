/** App mark: an H whose crossbar is an arrow, from one format to another. Its tile takes the colour of the tool. */
export function Logo({ className }: Readonly<{ className?: string }>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <rect width="24" height="24" rx="6.5" className="fill-primary" />
      <g className="fill-primary-content">
        <rect x="4.8" y="5" width="3.2" height="14" rx="1.6" />
        <rect x="16" y="5" width="3.2" height="14" rx="1.6" />
        <path className="logo-arrow" d="M7 10.6h3.6V9.2c0-.7.8-1.1 1.35-.65l3 2.75c.4.37.4 1.03 0 1.4l-3 2.75c-.55.45-1.35.05-1.35-.65v-1.4H7z" />
      </g>
    </svg>
  )
}
