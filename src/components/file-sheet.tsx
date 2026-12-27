/** Sheet of paper with a folded corner that names a format. The mark of the file tools. */
export function FileSheet({ label, className = '' }: Readonly<{ label: string; className?: string }>) {
  return (
    <span className={`sheet ${className}`}>
      <span>{label}</span>
    </span>
  )
}
