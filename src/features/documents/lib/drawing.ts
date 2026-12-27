import { ImageKind, OPS, Util, type PDFPageProxy } from 'pdfjs-dist'
import type { PDFOperatorList } from 'pdfjs-dist/types/src/display/api'
import type { Shape } from './figures.ts'
import type { Box, TextStyle } from './page.ts'

type Matrix = [number, number, number, number, number, number]

export interface DrawnPicture {
  box: Box
  bitmap: ImageBitmap
  /** Places a square whose side is 1 on the page. */
  transform: Matrix
}

export interface Drawing {
  lines: (Box & { color: string })[]
  fills: (Box & { color: string })[]
  pictures: DrawnPicture[]
  shapes: Shape[]
  /** True when the text is invisible, as in scans that went through text recognition. */
  hiddenText: boolean
  colorAt: (x: number, y: number) => string
}

interface State {
  matrix: Matrix
  fill: string
  stroke: string
  hidden: boolean
}

interface Glyph {
  width: number
  isSpace: boolean
}

interface PdfImage {
  width: number
  height: number
  kind?: number
  data?: Uint8ClampedArray
  bitmap?: ImageBitmap
}

const THIN = 2.5
const THICK = 5
const HIDDEN_TEXT = 3
const BLACK = '000000'
const FILLS = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke])
const STROKES = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke])
// Numbers that follow each step of a path: move, line, curve, short curve and close.
const STEP_LENGTH = [2, 2, 6, 4, 0]

const multiply = (a: number[], b: number[]): Matrix => Util.transform(a, b) as Matrix
const pointAt = ([a, b, c, d, e, f]: Matrix, x: number, y: number): [number, number] => [a * x + c * y + e, b * x + d * y + f]

function boxOf(matrix: Matrix, x1: number, y1: number, x2: number, y2: number): Box {
  const points = [pointAt(matrix, x1, y1), pointAt(matrix, x2, y1), pointAt(matrix, x1, y2), pointAt(matrix, x2, y2)]
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

const colorOf = (value: unknown): string => (typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value.slice(1) : BLACK)

const SIGNS = /cmex|cmsy|msam|msbm|dingbat|wingding|webding/i

/** Real name, weight and slant of a font. Embedded ones have a prefix, such as "ABCDEF+Calibri-Bold". */
export function fontNameOf(page: PDFPageProxy, id: string): { face: Pick<TextStyle, 'font' | 'bold' | 'italic'>; generic: string; sign: boolean } {
  const font = page.commonObjs.has(id) ? (page.commonObjs.get(id) as { name?: string; bold?: boolean; black?: boolean; italic?: boolean; fallbackName?: string }) : {}
  const name = (font.name ?? '').replace(/^[A-Z]{6}\+/, '')
  const face = {
    font: familyOf(name),
    bold: Boolean(font.bold || font.black) || /bold|black|heavy|demi|medi(?!um)|cmbx|-(bd|blk|hv)/i.test(name),
    italic: Boolean(font.italic) || /ital|obli|cmti|cmmi|-(?:it|bdit)\b/i.test(name),
  }
  return { face, generic: font.fallbackName ?? '', sign: SIGNS.test(name) }
}

/** Families that every Word has, for fonts whose name says nothing useful. */
const KNOWN: [RegExp, string][] = [
  [/^(cmr|cmb|cmti|cmmi|cmsy|cmex|msam|msbm|sfrm|lmroman|nimbusrom|times|tinos|liberationserif)/i, 'Times New Roman'],
  [/^(cmtt|sftt|lmmono|nimbusmon|courier|cousine|liberationmono)/i, 'Courier New'],
  [/^(cmss|lmsans|nimbussan|helvetica|swiss|univers|franklin|itcfranklin|arial|arimo|liberationsans)/i, 'Arial'],
  [/^carlito/i, 'Calibri'],
  [/^caladea/i, 'Cambria'],
]

export function familyOf(name: string): string {
  const known = KNOWN.find(([pattern]) => pattern.test(name))
  if (known) return known[1]
  const family = name
    .split(/[-,]/)[0]!
    .replace(/(PS)?(MT|PSMT)$/, '')
    .replace(/(?<=\p{Ll})(?=\p{Lu})/gu, ' ')
    .trim()
  return family || 'Calibri'
}

/** Follows the drawing instructions of a page, which pdf.js gives as a list. */
export async function readDrawing(page: PDFPageProxy, { fnArray, argsArray }: PDFOperatorList, viewport: number[]): Promise<Drawing> {
  const reader = new DrawingReader(viewport as Matrix)
  fnArray.forEach((operator, index) => reader.follow(operator, (argsArray[index] ?? []) as unknown[]))
  const pictures = await Promise.all(reader.images.map((image) => loadPicture(page, image)))
  return {
    lines: reader.lines,
    fills: reader.fills,
    pictures: pictures.filter((picture) => picture !== undefined),
    shapes: reader.shapes,
    hiddenText: reader.hidden > reader.shown,
    colorAt: reader.colorAt,
  }
}

/** Leaves the level text out of a painting, but not the signs. The list it gets has its own order, so it is followed again. */
export function skipText(viewport: number[], isSign: (font: string) => boolean): (index: number, list: PDFOperatorList) => boolean {
  const reader = new DrawingReader(viewport as Matrix)
  let followed = 0
  return (index, { fnArray, argsArray }) => {
    for (; followed <= index; followed++) reader.follow(fnArray[followed]!, (argsArray[followed] ?? []) as unknown[])
    return fnArray[index] !== OPS.showText || !reader.level || isSign(reader.font)
  }
}

class DrawingReader {
  readonly lines: (Box & { color: string })[] = []
  readonly fills: (Box & { color: string })[] = []
  readonly images: { source: unknown; transform: Matrix }[] = []
  readonly shapes: Shape[] = []
  /** True when the last text was level, and not turned like a stamp. */
  level = true
  font = ''
  shown = 0
  hidden = 0
  #state: State
  readonly #saved: State[] = []
  readonly #texts: { x: number; y: number; width: number; color: string }[] = []
  #text: Matrix = [1, 0, 0, 1, 0, 0]
  #line: Matrix = [1, 0, 0, 1, 0, 0]
  #size = 0
  #leading = 0
  #letterSpace = 0
  #wordSpace = 0
  #stretch = 1
  readonly #steps: Record<number, (args: unknown[]) => void>

  constructor(viewport: Matrix) {
    this.#state = { matrix: viewport, fill: BLACK, stroke: BLACK, hidden: false }
    const change = (next: Partial<State>) => {
      this.#state = { ...this.#state, ...next }
    }
    const save = () => this.#saved.push(this.#state)
    const restore = () => {
      this.#state = this.#saved.pop() ?? this.#state
    }
    const newLine = (x: number, y: number) => {
      this.#line = multiply(this.#line, [1, 0, 0, 1, x, y])
      this.#text = this.#line
    }
    const image = ([source]: unknown[]) => {
      this.images.push({ source, transform: this.#state.matrix })
    }
    this.#steps = {
      [OPS.save]: save,
      [OPS.restore]: restore,
      [OPS.transform]: (args) => change({ matrix: multiply(this.#state.matrix, args as number[]) }),
      [OPS.paintFormXObjectBegin]: ([matrix]) => {
        save()
        if (matrix) change({ matrix: multiply(this.#state.matrix, matrix as number[]) })
      },
      [OPS.paintFormXObjectEnd]: restore,
      [OPS.setFillRGBColor]: ([color]) => change({ fill: colorOf(color) }),
      [OPS.setStrokeRGBColor]: ([color]) => change({ stroke: colorOf(color) }),
      [OPS.constructPath]: ([operator, paths, bounds]) => this.#paint(operator as number, (paths as (ArrayLike<number> | null)[])[0] ?? null, bounds as ArrayLike<number> | null),
      [OPS.paintImageXObject]: image,
      [OPS.paintInlineImageXObject]: image,
      [OPS.beginText]: () => {
        this.#line = [1, 0, 0, 1, 0, 0]
        this.#text = this.#line
      },
      [OPS.setFont]: ([font, size]) => {
        this.font = font as string
        this.#size = size as number
      },
      [OPS.setLeading]: ([value]) => (this.#leading = -(value as number)),
      [OPS.setCharSpacing]: ([value]) => (this.#letterSpace = value as number),
      [OPS.setWordSpacing]: ([value]) => (this.#wordSpace = value as number),
      [OPS.setHScale]: ([value]) => (this.#stretch = (value as number) / 100),
      [OPS.setTextRenderingMode]: ([mode]) => change({ hidden: mode === HIDDEN_TEXT }),
      [OPS.moveText]: ([x, y]) => newLine(x as number, y as number),
      [OPS.setLeadingMoveText]: ([x, y]) => {
        this.#leading = y as number
        newLine(x as number, y as number)
      },
      [OPS.nextLine]: () => newLine(0, this.#leading),
      [OPS.setTextMatrix]: (args) => {
        const values = (typeof args[0] === 'number' ? args : args[0]) as ArrayLike<number>
        this.#line = Array.from(values) as Matrix
        this.#text = this.#line
      },
      [OPS.showText]: ([glyphs]) => this.#show(glyphs as (Glyph | number)[]),
    }
  }

  follow(operator: number, args: unknown[]): void {
    this.#steps[operator]?.(args)
  }

  readonly colorAt = (x: number, y: number): string =>
    this.#texts.find((text) => Math.abs(text.y - y) < 1 && x >= text.x - 0.5 && x < text.x + text.width - 0.1)?.color ?? BLACK

  #show(glyphs: (Glyph | number)[]): void {
    const { matrix, fill, hidden } = this.#state
    let advance = 0
    for (const glyph of glyphs) {
      if (typeof glyph === 'number') advance -= (glyph * this.#size) / 1000
      else if (glyph) advance += (glyph.width * this.#size) / 1000 + this.#letterSpace + (glyph.isSpace ? this.#wordSpace : 0)
    }
    const place = multiply(matrix, this.#text)
    this.#texts.push({ x: place[4], y: place[5], width: advance * this.#stretch * Math.hypot(place[0], place[1]), color: fill })
    this.level = Math.abs(place[1]) <= Math.abs(place[0])
    this.#text = multiply(this.#text, [1, 0, 0, 1, advance * this.#stretch, 0])
    if (hidden) this.hidden += glyphs.length
    else this.shown += glyphs.length
  }

  #paint(operator: number, path: ArrayLike<number> | null, bounds: ArrayLike<number> | null): void {
    const filled = FILLS.has(operator)
    const stroked = STROKES.has(operator)
    if (!path || !bounds || (!filled && !stroked)) return
    const box = boxOf(this.#state.matrix, bounds[0]!, bounds[1]!, bounds[2]!, bounds[3]!)
    const straight = this.#walk(path, stroked)
    this.shapes.push({ ...box, complex: !straight })
    if (filled) this.#fill(path, box)
  }

  #fill(path: ArrayLike<number>, box: Box): void {
    // Some programs draw their lines as very thin rectangles.
    const [thickness, length] = [Math.min(box.width, box.height), Math.max(box.width, box.height)]
    if (thickness < THIN || (thickness < THICK && length > thickness * 20)) this.lines.push({ ...box, color: this.#state.fill })
    else if (path.length <= 16) this.fills.push({ ...box, color: this.#state.fill })
  }

  /** Follows a path and keeps its lines when they are drawn. True when all of them are horizontal or vertical. */
  #walk(path: ArrayLike<number>, drawn: boolean): boolean {
    let straight = true
    let from: [number, number] = [0, 0]
    let start = from
    const draw = (to: [number, number]) => {
      const box = { x: Math.min(from[0], to[0]), y: Math.min(from[1], to[1]), width: Math.abs(from[0] - to[0]), height: Math.abs(from[1] - to[1]) }
      if (Math.min(box.width, box.height) >= 0.5) straight = false
      else if (drawn && Math.max(box.width, box.height) > THIN) this.lines.push({ ...box, color: this.#state.stroke })
      from = to
    }
    let index = 0
    while (index < path.length) {
      const step = path[index]!
      const length = STEP_LENGTH[step] ?? 0
      const point = length ? pointAt(this.#state.matrix, path[index + length - 1]!, path[index + length]!) : start
      if (step === 0) {
        from = point
        start = point
      } else if (step === 1 || step === 4) draw(point)
      else {
        straight = false
        from = point
      }
      index += length + 1
    }
    return straight
  }
}

/** Waits for a picture that pdf.js decodes in its own worker. */
function findImage(page: PDFPageProxy, source: unknown): Promise<PdfImage | null> {
  if (typeof source !== 'string') return Promise.resolve(source as PdfImage | null)
  const store = source.startsWith('g_') ? page.commonObjs : page.objs
  return new Promise((resolve) => {
    store.get(source, resolve)
  })
}

async function loadPicture(page: PDFPageProxy, { source, transform }: { source: unknown; transform: Matrix }): Promise<DrawnPicture | undefined> {
  const image = await findImage(page, source)
  const box = boxOf(transform, 0, 0, 1, 1)
  // Tiny pictures are lines and dots.
  if (!image || box.width < 4 || box.height < 4) return undefined
  const bitmap = image.bitmap ? await createImageBitmap(image.bitmap) : await createImageBitmap(pixelsOf(image))
  return { box, bitmap, transform }
}

function pixelsOf({ width, height, kind, data }: PdfImage): ImageData {
  const pixels = new ImageData(width, height)
  const target = pixels.data
  if (kind === ImageKind.RGBA_32BPP) target.set(data!)
  else if (kind === ImageKind.RGB_24BPP) {
    for (let from = 0, to = 0; to < target.length; from += 3, to += 4) {
      target.set(data!.subarray(from, from + 3), to)
      target[to + 3] = 255
    }
  } else {
    // One bit for each point, and every row starts on a new byte.
    const stride = Math.ceil(width / 8)
    for (let index = 0; index < width * height; index++) {
      const column = index % width
      const bit = (data![Math.floor(index / width) * stride + (column >> 3)]! >> (7 - (column % 8))) & 1
      target.fill(bit * 255, index * 4, index * 4 + 3)
      target[index * 4 + 3] = 255
    }
  }
  return pixels
}
