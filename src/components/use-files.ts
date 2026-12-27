import { useEffect, useEffectEvent, useState } from 'react'

/** Accepts files dropped or pasted anywhere on the page. True while something is being dragged over it. */
export function useFiles(onFiles: (files: File[]) => void): boolean {
  const [dragging, setDragging] = useState(false)

  const receive = useEffectEvent((event: Event, data: DataTransfer | null) => {
    const files = [...(data?.files ?? [])]
    if (!files.length) return
    event.preventDefault()
    onFiles(files)
  })

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let leaving: ReturnType<typeof setTimeout> | undefined
    const over = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes('Files')) return
      event.preventDefault()
      // This event repeats while the files are over the page, so its absence means they left.
      clearTimeout(leaving)
      leaving = setTimeout(() => setDragging(false), 200)
      setDragging(true)
    }
    const drop = (event: DragEvent) => {
      setDragging(false)
      receive(event, event.dataTransfer)
    }
    document.addEventListener('dragover', over, { signal })
    document.addEventListener('drop', drop, { signal })
    document.addEventListener('paste', (event) => receive(event, event.clipboardData), { signal })
    return () => {
      clearTimeout(leaving)
      controller.abort()
    }
  }, [])

  return dragging
}
