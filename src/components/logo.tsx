/** App mark: a play button turned into a download arrow. Its tile takes the platform's colour. */
export function Logo({ className }: Readonly<{ className?: string }>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <rect width="24" height="24" rx="7" className="fill-primary" />
      <g className="fill-primary-content">
        <path
          className="logo-arrow"
          d="M7 6.2h10c1.05 0 1.62 1.23.94 2.03l-5 5.87a1.24 1.24 0 0 1-1.88 0l-5-5.87C5.38 7.43 5.95 6.2 7 6.2Z"
        />
        <rect x="6" y="16.2" width="12" height="2.6" rx="1.3" />
      </g>
    </svg>
  )
}
