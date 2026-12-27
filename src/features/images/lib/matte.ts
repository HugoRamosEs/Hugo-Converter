/** Side of the square mask made by the model. */
export const MASK_SIDE = 1024

const EDGE_RADIUS = 4
const EDGE_SOFTNESS = 1e-4
const COLOUR_RADIUS = 20

type Plane = Float32Array<ArrayBuffer>
type Picture = Pick<ImageData, 'data' | 'width' | 'height'>

/** Mean of the pixels around each one. Its cost does not depend on the radius. */
function blurRows(source: Plane, target: Plane, side: number, radius: number): void {
  const size = 2 * radius + 1
  for (let row = 0; row < side; row++) {
    const start = row * side
    const end = start + side - 1
    let sum = source[start]! * radius
    for (let i = 0; i <= radius; i++) sum += source[start + i]!
    for (let column = 0; column < side; column++) {
      // The result is written turned, so running this twice covers both directions.
      target[column * side + row] = sum / size
      sum += source[Math.min(start + column + radius + 1, end)]! - source[Math.max(start + column - radius, start)]!
    }
  }
}

function blur(plane: Plane, side: number, radius: number): Plane {
  const turned = new Float32Array(plane.length)
  const result = new Float32Array(plane.length)
  blurRows(plane, turned, side, radius)
  blurRows(turned, result, side, radius)
  return result
}

/** How opacity follows brightness in each area, and the colours on both sides of the edge. */
interface Guide {
  slope: Plane
  base: Plane
  subject: Plane[]
  backdrop: Plane[]
}

const brightness = (data: Uint8ClampedArray, index: number): number => (data[index]! * 0.299 + data[index + 1]! * 0.587 + data[index + 2]! * 0.114) / 255

function readGuide({ data }: Picture, mask: Uint8Array, side: number): Guide {
  const length = side * side
  const plane = (valueAt: (index: number) => number): Plane => {
    const values = new Float32Array(length)
    for (let index = 0; index < length; index++) values[index] = valueAt(index)
    return values
  }
  const alpha = plane((i) => mask[i]! / 255)
  const light = plane((i) => brightness(data, i * 4))

  // Guided filter: near an edge, opacity is a straight line that depends on brightness.
  const [alphaMean, lightMean, product, square] = [alpha, light, plane((i) => alpha[i]! * light[i]!), plane((i) => light[i]! ** 2)].map((values) => blur(values, side, EDGE_RADIUS)) as [Plane, Plane, Plane, Plane]
  const slope = plane((i) => (product[i]! - alphaMean[i]! * lightMean[i]!) / (square[i]! - lightMean[i]! ** 2 + EDGE_SOFTNESS))
  const base = plane((i) => alphaMean[i]! - slope[i]! * lightMean[i]!)

  const weight = blur(alpha, side, COLOUR_RADIUS)
  const colours = [0, 1, 2].map((channel) => {
    const all = blur(plane((i) => data[i * 4 + channel]!), side, COLOUR_RADIUS)
    const own = blur(plane((i) => data[i * 4 + channel]! * alpha[i]!), side, COLOUR_RADIUS)
    return { subject: plane((i) => own[i]! / (weight[i]! + 1e-5)), backdrop: plane((i) => (all[i]! - own[i]!) / (1 - weight[i]! + 1e-5)) }
  })
  return {
    slope: blur(slope, side, EDGE_RADIUS),
    base: blur(base, side, EDGE_RADIUS),
    subject: colours.map(({ subject }) => subject),
    backdrop: colours.map(({ backdrop }) => backdrop),
  }
}

/** Place of a pixel in the small mask: its two nearest positions and how close it is to the second. */
interface Spot {
  first: number
  step: number
  weight: number
}

function spotsOf(length: number, side: number): Spot[] {
  return Array.from({ length }, (_, index) => {
    const position = Math.min(Math.max(((index + 0.5) * side) / length - 0.5, 0), side - 1)
    const first = Math.floor(position)
    return { first, step: first < side - 1 ? 1 : 0, weight: position - first }
  })
}

/** Gives one pixel its opacity and takes the old background out of its colour. */
function refine(data: Uint8ClampedArray, pixel: number, guide: Guide, read: (plane: Plane) => number): void {
  const alpha = Math.min(Math.max(read(guide.slope) * brightness(data, pixel) + read(guide.base), 0), 1)
  for (let channel = 0; channel < 3; channel++) {
    const inner = read(guide.subject[channel]!)
    data[pixel + channel] = inner + alpha * (data[pixel + channel]! - alpha * inner - (1 - alpha) * read(guide.backdrop[channel]!))
  }
  data[pixel + 3] = data[pixel + 3]! * alpha
}

/**
 * Makes the background of `picture` transparent.
 * The mask is small, so its edges are redrawn with the detail of the picture.
 * `small` is the same picture at the size of the mask.
 */
export function cutOut({ data, width, height }: Picture, small: Picture, mask: Uint8Array): void {
  const side = small.width
  const guide = readGuide(small, mask, side)
  const columns = spotsOf(width, side)
  const rows = spotsOf(height, side)

  for (let index = 0; index < width * height; index++) {
    const column = columns[index % width]!
    const row = rows[Math.floor(index / width)]!
    const a = row.first * side + column.first
    const b = a + column.step
    const c = a + row.step * side
    const d = b + row.step * side
    const sum = mask[a]! + mask[b]! + mask[c]! + mask[d]!
    // Most pixels are far from any edge and need no more work.
    if (sum === 0) data[index * 4 + 3] = 0
    if (sum === 0 || sum === 1020) continue
    refine(data, index * 4, guide, (plane) => {
      const top = plane[a]! + (plane[b]! - plane[a]!) * column.weight
      const bottom = plane[c]! + (plane[d]! - plane[c]!) * column.weight
      return top + (bottom - top) * row.weight
    })
  }
}
