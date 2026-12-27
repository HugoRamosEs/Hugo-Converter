import { useEffect, useRef } from 'react'

/** Title of the work screen for screen readers. It takes the focus that the start screen had, which would be lost. */
export function WorkTitle({ children }: Readonly<{ children: string }>) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (document.activeElement === document.body) title.current?.focus({ preventScroll: true })
  }, [])
  return (
    <h1 ref={title} tabIndex={-1} className="sr-only">
      {children}
    </h1>
  )
}
