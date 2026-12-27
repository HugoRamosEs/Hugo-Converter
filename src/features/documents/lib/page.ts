/** Position on the page in points, counted from its top left corner. */
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface TextStyle {
  font: string
  size: number
  bold: boolean
  italic: boolean
  /** Six hexadecimal digits. */
  color: string
  underline?: boolean
  /** Small text above or below the line. */
  raised?: 'super' | 'sub'
  link?: string
  /** Colour painted behind the text. */
  shade?: string
}

/** Piece of text with one style. Its `y` is the baseline. */
export interface TextPiece extends TextStyle {
  text: string
  x: number
  y: number
  width: number
  /** Width of the same text in Word, which is rarely the one of the PDF. */
  natural?: number
  /** Width of a space in Word. */
  space?: number
  /** True for signs that Word has no font for, such as the parts of a formula. */
  sign?: boolean
}

export interface Picture extends Box {
  data: Uint8Array<ArrayBuffer>
  type: 'png' | 'jpg'
}

/** What a page of a PDF holds, with no structure: a PDF only says where each thing is painted. */
export interface PageContent {
  width: number
  height: number
  texts: TextPiece[]
  /** Straight lines, either horizontal or vertical. */
  lines: (Box & { color: string })[]
  /** Painted rectangles. */
  fills: (Box & { color: string })[]
  pictures: Picture[]
  /** Paints the page without the text above. */
  paintBackground?: () => Promise<Picture>
}

export const right = ({ x, width }: Pick<Box, 'x' | 'width'>): number => x + width
export const bottom = ({ y, height }: Pick<Box, 'y' | 'height'>): number => y + height

export const contains = (outer: Box, x: number, y: number): boolean => x >= outer.x && x <= right(outer) && y >= outer.y && y <= bottom(outer)

export function unite(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((box) => box.x))
  const y = Math.min(...boxes.map((box) => box.y))
  return { x, y, width: Math.max(...boxes.map(right)) - x, height: Math.max(...boxes.map(bottom)) - y }
}

export const median = (values: number[]): number => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0
