export interface Size {
  width: number
  height: number
}

/** Area given as fractions of the whole, so it fits any size of the same picture. */
export interface Rect extends Size {
  x: number
  y: number
}

/** Changes to one picture. They are applied in this order: quarter turns, mirrors, tilt and crop. */
export interface Edits {
  /** Quarter turns to the right. It may be negative. */
  quarter: number
  flipX: boolean
  flipY: boolean
  /** Degrees, from -45 to 45. */
  tilt: number
  crop: Rect
  /** True to remove the background. */
  cutout: boolean
}

export const FULL: Rect = { x: 0, y: 0, width: 1, height: 1 }
export const NO_EDITS: Edits = { quarter: 0, flipX: false, flipY: false, tilt: 0, crop: FULL, cutout: false }
const MIN_CROP = 0.04

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max)

export const isFull = ({ width, height }: Rect): boolean => width === 1 && height === 1

export const isEdited = ({ quarter, flipX, flipY, tilt, crop, cutout }: Edits): boolean =>
  quarter % 4 !== 0 || flipX || flipY || tilt !== 0 || !isFull(crop) || cutout

/** Turns what is on screen a quarter to the right (1) or to the left (-1). */
export function turn(edits: Edits, direction: 1 | -1): Edits {
  const { x, y, width, height } = edits.crop
  // A mirrored picture turns the other way before its mirror is applied.
  const quarter = edits.quarter + (edits.flipX === edits.flipY ? direction : -direction)
  const crop = direction === 1 ? { x: 1 - y - height, y: x, width: height, height: width } : { x: y, y: 1 - x - width, width: height, height: width }
  return { ...edits, quarter, crop }
}

/** Mirrors what is on screen, so the tilt and the crop are mirrored too. */
export function flip(edits: Edits, axis: 'x' | 'y'): Edits {
  const { crop } = edits
  const mirrored = { ...edits, tilt: edits.tilt === 0 ? 0 : -edits.tilt }
  return axis === 'x'
    ? { ...mirrored, flipX: !edits.flipX, crop: { ...crop, x: 1 - crop.x - crop.width } }
    : { ...mirrored, flipY: !edits.flipY, crop: { ...crop, y: 1 - crop.y - crop.height } }
}

/** Size of the picture once turned. A tilted one is reduced until no empty corner shows. */
export function frameOf({ quarter, tilt }: Edits, size: Size): Size {
  const { width, height } = quarter % 2 ? { width: size.height, height: size.width } : size
  const angle = (Math.abs(tilt) * Math.PI) / 180
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
  const scale = Math.min(width / (width * cos + height * sin), height / (width * sin + height * cos))
  return { width: width * scale, height: height * scale }
}

/** Final size in pixels, before any resize. */
export function editedSize(edits: Edits, size: Size): Size {
  const frame = frameOf(edits, size)
  return {
    width: Math.max(1, Math.round(frame.width * edits.crop.width)),
    height: Math.max(1, Math.round(frame.height * edits.crop.height)),
  }
}

/** Largest centred area with the given proportion of width to height, in fractions. */
export function centredCrop(ratio: number): Rect {
  const width = Math.min(1, ratio)
  const height = Math.min(1, 1 / ratio)
  return { x: (1 - width) / 2, y: (1 - height) / 2, width, height }
}

export type Handle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

/** New length of one side and its largest possible value, counted from the edge that stays still. */
function stretch(start: number, length: number, delta: number, first: boolean, last: boolean): [length: number, limit: number] {
  if (last) return [length + delta, 1 - start]
  if (first) return [length - delta, start + length]
  return [length, 2 * Math.min(start + length / 2, 1 - start - length / 2)]
}

const placed = (start: number, length: number, next: number, first: boolean, last: boolean): number => {
  if (last) return start
  return first ? start + length - next : start + (length - next) / 2
}

/** Moves or resizes the crop area. With a ratio, both sides change together. */
export function dragCrop(start: Rect, handle: Handle, dx: number, dy: number, ratio?: number): Rect {
  if (handle === 'move') {
    return { ...start, x: clamp(start.x + dx, 0, 1 - start.width), y: clamp(start.y + dy, 0, 1 - start.height) }
  }
  const [north, south, east, west] = ['n', 's', 'e', 'w'].map((side) => handle.includes(side)) as [boolean, boolean, boolean, boolean]
  const [wantedWidth, widthLimit] = stretch(start.x, start.width, dx, west, east)
  const [wantedHeight, heightLimit] = stretch(start.y, start.height, dy, north, south)

  let width = east || west ? clamp(wantedWidth, MIN_CROP, widthLimit) : start.width
  let height = north || south ? clamp(wantedHeight, MIN_CROP, heightLimit) : start.height
  if (ratio) {
    width = Math.min(east || west ? width : height * ratio, widthLimit, heightLimit * ratio)
    height = width / ratio
  }
  return { x: placed(start.x, start.width, width, west, east), y: placed(start.y, start.height, height, north, south), width, height }
}
