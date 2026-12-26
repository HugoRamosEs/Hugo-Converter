import { useLayoutEffect, useRef } from 'react'

const TIMING = { duration: 450, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }

/** Slides an element from its old height on the page to the new one. Only moves a layer, so it stays smooth. */
export function useGlide<T extends HTMLElement>(moved: boolean) {
  const element = useRef<T>(null)
  const last = useRef<number>(undefined)

  useLayoutEffect(() => {
    const top = element.current!.getBoundingClientRect().top + window.scrollY
    const distance = (last.current ?? top) - top
    last.current = top
    if (!distance || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    element.current!.animate({ transform: [`translateY(${distance}px)`, 'none'] }, TIMING)
  }, [moved])

  return element
}
