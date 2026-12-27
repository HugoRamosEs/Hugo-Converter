const STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]
export const MIN_ZOOM = STEPS[0]!
export const MAX_ZOOM = STEPS.at(-1)!

/** Next zoom of the buttons, from any value that the wheel left. */
export function stepZoom(zoom: number, direction: 1 | -1): number {
  const next = direction > 0 ? STEPS.find((step) => step > zoom + 0.01) : STEPS.findLast((step) => step < zoom - 0.01)
  return next ?? (direction > 0 ? MAX_ZOOM : MIN_ZOOM)
}

/** Zoom after turning the wheel or pinching on a touchpad. */
export const wheelZoom = (zoom: number, delta: number): number => Math.min(Math.max(zoom * Math.exp(-delta / 200), MIN_ZOOM), MAX_ZOOM)
