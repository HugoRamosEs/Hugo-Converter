import { bottom, contains, right, unite, type Box, type TextPiece } from './page.ts'

/** Painted area. It is `complex` when it has curves or slanted lines, which tables and frames do not. */
export interface Shape extends Box {
  complex: boolean
}

const REACH = 6
const MIN_SIDE = 14
const MIN_COMPLEX = 3
/** With more text than this, it is a page with decorations and not a chart. */
const MAX_TEXT = 700

const grow = ({ x, y, width, height }: Box, by: number): Box => ({ x: x - by, y: y - by, width: width + 2 * by, height: height + 2 * by })
const overlap = (a: Box, b: Box): boolean => a.x <= right(b) && b.x <= right(a) && a.y <= bottom(b) && b.y <= bottom(a)

/** Says whether the middle of a text is inside an area. */
export const holds = (area: Box, { x, y, width, size }: TextPiece): boolean => contains(area, x + width / 2, y - size * 0.3)

/** Finds the drawings made of many shapes, such as charts. Word cannot build them again, so they become pictures. */
export function findFigures(shapes: Shape[], texts: TextPiece[], page: { width: number; height: number }): Box[] {
  let groups: { box: Box; complex: number }[] = []
  for (const shape of shapes) {
    // The paper behind a drawing is not part of it, and it would join everything.
    if (shape.width * shape.height > page.width * page.height * (shape.complex ? 0.8 : 0.25)) continue
    const near = groups.filter(({ box }) => overlap(grow(shape, REACH), box))
    const joined = {
      box: unite([shape, ...near.map(({ box }) => box)]),
      complex: near.reduce((sum, { complex }) => sum + complex, Number(shape.complex)),
    }
    groups = [...groups.filter((group) => !near.includes(group)), joined]
  }
  return groups
    .filter(({ box, complex }) => {
      if (complex < MIN_COMPLEX || Math.min(box.width, box.height) < MIN_SIDE) return false
      const inside = texts.filter((text) => holds(box, text))
      return inside.reduce((sum, { text }) => sum + text.length, 0) <= MAX_TEXT
    })
    .map(({ box }) => fit(grow(box, 2), page))
}

function fit(box: Box, page: { width: number; height: number }): Box {
  const x = Math.max(0, box.x)
  const y = Math.max(0, box.y)
  return { x, y, width: Math.min(right(box), page.width) - x, height: Math.min(bottom(box), page.height) - y }
}
