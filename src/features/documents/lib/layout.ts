import { bottom, contains, median, right, unite, type Box, type PageContent, type Picture, type TextPiece, type TextStyle } from './page.ts'
import { findTables, type Grid } from './tables.ts'

export type Align = 'left' | 'center' | 'right' | 'justify'

export interface Run extends TextStyle {
  /** A tab jumps to the next stop. A soft hyphen is where the PDF broke a word. */
  text: string
  /** Points added after each letter, so the line is as wide as in the PDF. */
  spacing?: number
}

export interface Paragraph {
  kind: 'text'
  runs: Run[]
  align: Align
  /** Distances in points. */
  before: number
  indent: number
  indentRight: number
  firstLine: number
  /** Distance from one line to the next, in points. */
  pitch: number
  tabs: number[]
  /** 1 to 3 for titles. */
  level?: number
}

export interface Table {
  kind: 'table'
  before: number
  indent: number
  grid: Grid
  cells: { paragraphs: Paragraph[]; shade?: string }[]
  /** Height that its text needs beyond the one it has in the PDF. */
  overflow: number
}

export interface Figure {
  kind: 'picture'
  before: number
  indent: number
  picture: Picture
  /** True when it shares its place with text, so it keeps its exact position. */
  floating: boolean
}

/** Horizontal line across the text. */
export interface Rule {
  kind: 'rule'
  before: number
  indent: number
  indentRight: number
  thickness: number
  color: string
}

export type Block = Paragraph | Table | Figure | Rule

/** Part of a page whose text goes in one or more columns. */
export interface Band {
  /** Empty space above it. */
  before: number
  columns: { width: number; blocks: Block[] }[]
  /** Space between columns. */
  gap: number
}

export interface PageLayout {
  width: number
  height: number
  margin: { top: number; right: number; bottom: number; left: number }
  bands: Band[]
  /** True for forms and formulas, whose parts are not a list of blocks one under another. */
  tangled: boolean
}

/** Text on the same baseline, with no wide gaps. */
export interface Line extends Box {
  pieces: TextPiece[]
  baseline: number
  size: number
}

const COLUMN_GAP = 9
const MIN_RULE = 30
const MIN_COLUMN_LINES = 4
const BULLET = /^([•◦▪■●○–—*-]|\(?(\d{1,3}|[a-zA-Z])[.)])\s+/
const LARGEST_MARGIN = 72
/** Below it printers cut the page. Smaller than usual, because Word may need a little more room than the PDF. */
const BOTTOM_MARGIN = 12
/** Word stores the space between letters in twentieths of a point. */
const TWIP = 0.05
/** A page whose text would move down more than this, in points, is kept as it is. */
const DRIFT = 8
/** Lines next to a table that make a page a form. */
const MIN_BESIDE = 3
/** Room that lines without a common edge get on their right, so rounding never breaks them. */
const SLACK = 1.5
/** Part of a line that is above its baseline, in Word. */
const ASCENT = 0.8
const SINGLE_PITCH = 1.17

const sizeOf = (pieces: TextPiece[]): number => Math.max(...pieces.map(({ size }) => size))

function makeLine(pieces: TextPiece[]): Line {
  const size = sizeOf(pieces)
  const baseline = pieces[0]!.y
  const x = pieces[0]!.x
  return { pieces, baseline, size, x, y: baseline - size * 0.8, width: Math.max(...pieces.map(right)) - x, height: size }
}

/** Puts small raised or lowered texts, such as the number of a note, on the line of the text next to them. */
export function settle(texts: TextPiece[]): TextPiece[] {
  const settled: TextPiece[] = []
  const hosts = (text: TextPiece, host: TextPiece, gap: number): boolean =>
    text.size < host.size * 0.85 &&
    Math.abs(gap) < host.size * 0.35 &&
    text.y > host.y - host.size * 0.7 &&
    text.y < host.y + host.size * 0.4 &&
    (host.raised !== undefined || Math.abs(text.y - host.y) > host.size * 0.05)
  for (const text of texts.toSorted((a, b) => a.x - b.x)) {
    const host = settled.findLast((other) => hosts(text, other, text.x - right(other))) ?? texts.find((other) => hosts(text, other, other.x - right(text)))
    settled.push(host ? { ...text, y: host.y, size: host.size, raised: text.y < host.y ? 'super' : 'sub' } : text)
  }
  return settled
}

/** Joins the pieces that share a baseline, and splits them again where the gap is too wide for a space or they overlap. */
export function linesOf(texts: TextPiece[]): Line[] {
  const rows: TextPiece[][] = []
  for (const text of texts.toSorted((a, b) => a.y - b.y)) {
    const row = rows.findLast((candidate) => Math.abs(candidate[0]!.y - text.y) < Math.min(candidate[0]!.size, text.size) * 0.35)
    if (row) row.push(text)
    else rows.push([text])
  }
  return rows.flatMap((row) => {
    const lines: TextPiece[][] = []
    for (const piece of row.toSorted((a, b) => a.x - b.x)) {
      const line = lines.findLast((candidate) => {
        const gap = piece.x - right(candidate.at(-1)!)
        return gap <= Math.max(piece.size * 1.2, COLUMN_GAP) && gap > -piece.size * 0.5
      })
      if (line) line.push(piece)
      else lines.push([piece])
    }
    return lines.map(makeLine)
  })
}

/** Finds an empty vertical strip that splits the lines in two groups that are both real columns. */
function findGutter(lines: Line[]): { x: number; width: number } | undefined {
  const spans = lines.toSorted((a, b) => a.x - b.x)
  let edge = -Infinity
  for (const [index, line] of spans.entries()) {
    if (line.x - edge > COLUMN_GAP && index >= MIN_COLUMN_LINES && spans.length - index >= MIN_COLUMN_LINES) {
      const [first, second] = [spans.slice(0, index), spans.slice(index)]
      const wordsPerLine = (group: Line[]) => median(group.map(({ pieces }) => pieces.map(({ text }) => text).join('').length))
      // Short texts next to each other are data, not columns of prose.
      if (Math.min(wordsPerLine(first), wordsPerLine(second)) >= 20) return { x: edge, width: line.x - edge }
    }
    edge = Math.max(edge, right(line))
  }
  return undefined
}

interface LineBand {
  lines: Line[]
  gutter?: { x: number; width: number }
}

/** Puts neighbours without columns back together. */
const joinBands = (bands: LineBand[]): LineBand[] =>
  bands.reduce<LineBand[]>((joined, band) => {
    const last = joined.at(-1)
    if (last && !last.gutter && !band.gutter) last.lines.push(...band.lines)
    else joined.push(band)
    return joined
  }, [])

/** Cuts the page in horizontal bands. Whatever crosses both columns, such as a line or a picture, starts another one. */
function bandsOf(lines: Line[], wide: Box[]): LineBand[] {
  const cuts = [-Infinity, ...wide.map(({ y }) => y).toSorted((a, b) => a - b), Infinity]
  const parts = cuts.slice(1).map((cut, index) => lines.filter(({ y, size }) => y + size / 2 >= cuts[index]! && y + size / 2 < cut))
  return joinBands(parts.filter((part) => part.length).flatMap(splitBands))
}

/** Splits lines in bands, so a title above two columns stays whole. */
function splitBands(lines: Line[]): LineBand[] {
  const sorted = lines.toSorted((a, b) => a.y - b.y)
  const whole = findGutter(sorted)
  if (whole || sorted.length < MIN_COLUMN_LINES * 2) return [{ lines: sorted, gutter: whole }]

  // Lines that cross the middle belong to a single column. The rest may be in two.
  const { x, width } = unite(sorted)
  const middle = x + width / 2
  const crosses = (line: Line): boolean => line.x < middle - COLUMN_GAP && right(line) > middle + COLUMN_GAP
  const bands: Line[][] = []
  let previous: boolean | undefined
  for (const line of sorted) {
    const current = crosses(line)
    if (current !== previous) bands.push([])
    bands.at(-1)!.push(line)
    previous = current
  }
  return joinBands(bands.map((band) => ({ lines: band, gutter: findGutter(band) })))
}

const sameStyle = (a: TextStyle, b: TextStyle): boolean =>
  a.font === b.font && Math.abs(a.size - b.size) < 0.3 && a.bold === b.bold && a.italic === b.italic && a.color === b.color && a.underline === b.underline && a.link === b.link && a.raised === b.raised && a.shade === b.shade

const sameRun = (a: Run, b: Run): boolean => sameStyle(a, b) && a.spacing === b.spacing

function pushRun(runs: Run[], { text, font, size, bold, italic, color, underline, link, raised, shade, spacing }: Run): void {
  const run = { text, font, size, bold, italic, color, underline, link, raised, shade, spacing }
  const last = runs.at(-1)
  if (last && sameRun(last, run)) last.text += text
  else runs.push(run)
}

/** Rounds down, because a line that is too wide would break. Tiny values are not worth another run. */
function spacingOf(room: number, letters: number): number | undefined {
  const spacing = Math.floor(room / letters / TWIP + 0.001) * TWIP
  return spacing < 0 || spacing > TWIP * 1.5 ? Number(spacing.toFixed(2)) : undefined
}

/** True when Word breaks a justified line at the same place without help. */
function breaksAlone({ pieces, width }: Line, next: Line): boolean {
  let total = 0
  let end = pieces[0]!.x
  for (const piece of pieces) {
    total += piece.natural! + (piece.x - end > piece.size * 0.18 ? piece.space! : 0)
    end = right(piece)
  }
  const [following] = next.pieces as [TextPiece]
  const [word = ''] = following.text.split(' ')
  const nextWidth = (following.natural! * word.length) / following.text.length
  return total <= width - 0.5 && total + following.space! + nextWidth > width + 0.5
}

/** Joins the end of a line with the start of the next one, even when a word was broken between them. */
function joinLines(last: Run, start: TextPiece): void {
  const split = /\p{Ll}[-\u00ad]$/u.test(last.text) && /^\p{Ll}/u.test(start.text)
  // The hyphen of a word such as "English-to-German" is part of it.
  if (split && !/^\p{Ll}+-/u.test(start.text)) last.text = `${last.text.slice(0, -1)}\u00ad`
  else if (!split && !last.text.endsWith(' ')) last.text += ' '
}

/** Adds a line to a paragraph, with the spaces that the PDF only shows as gaps. Lines that are `free` keep the widths of Word. */
function addLine(runs: Run[], { pieces }: Line, free = false): void {
  const last = runs.at(-1)
  const [start] = pieces
  if (last && start) joinLines(last, start)
  let end = start?.x ?? 0
  for (const piece of pieces) {
    addPiece(runs, piece, piece.x - end, free)
    end = right(piece)
  }
}

function addPiece(runs: Run[], piece: TextPiece, space: number, free: boolean): void {
  let { text } = piece
  let gap = space > piece.size * 0.18 && !runs.at(-1)?.text.endsWith(' ') && !text.startsWith(' ') ? space : 0
  // A wide gap is a space of its own, so the letters next to it keep their distance.
  if (gap && !free && piece.space !== undefined && space > piece.space * 2) {
    pushRun(runs, { ...piece, text: ' ', spacing: spacingOf(space - piece.space, 1) })
    gap = 0
  }
  if (gap) text = ` ${text}`
  pushRun(runs, { ...piece, text, spacing: free ? undefined : fit(piece, gap) })
}

/** Space between letters that gives a piece the width it has in the PDF, counting the gap before it. */
function fit({ text, width, natural, space = 0, raised }: TextPiece, gap: number): number | undefined {
  // Word makes raised text smaller by its own rules.
  if (natural === undefined || raised) return undefined
  return gap ? spacingOf(gap + width - space - natural, text.length + 1) : spacingOf(width - natural, text.length)
}

/** Area that a column of text fills. */
interface Area {
  x: number
  width: number
  /** Where most of its lines end, when they share an edge. */
  edge?: number
}

const EDGE_TOLERANCE = 1.5

/** Finds the edge that at least three lines share, which is where the text of the PDF turned. */
function sharedEdge(lines: Line[]): number | undefined {
  const ends = lines.map(right)
  const votes = ends.map((end) => ends.filter((other) => Math.abs(other - end) < EDGE_TOLERANCE).length)
  const most = Math.max(...votes)
  return most > 2 ? ends[votes.indexOf(most)] : undefined
}

function alignOf(lines: Line[], area: Area): Align {
  const tolerance = Math.max(2, lines[0]!.size * 0.4)
  const lefts = lines.map(({ x }) => x - area.x)
  const rights = lines.map((line) => right(area) - right(line))
  // Every line but the last one reaches the same edge.
  const edge = Math.min(...rights)
  const proven = lines.length > 2 || (lines.length === 2 && area.edge !== undefined && Math.abs(right(lines[0]!) - area.edge) < EDGE_TOLERANCE)
  if (proven && rights.slice(0, -1).every((gap) => gap - edge < tolerance) && lefts.slice(1).every((left) => Math.abs(left - lefts[1]!) < tolerance)) return 'justify'
  const centred = lines.every((_, index) => Math.abs(lefts[index]! - rights[index]!) < tolerance * 2)
  if (centred && Math.max(...lefts) > tolerance * 2) return 'center'
  if (rights.every((gap) => gap < tolerance) && Math.min(...lefts) > area.width * 0.25) return 'right'
  return 'left'
}

/** Where the lines of a paragraph turn: an edge that two of them share, or the one of the column. */
function edgeOf(lines: Line[], area: Area): number {
  const ends = lines.map(right).toSorted((a, b) => b - a)
  const shared = ends.find((end, index) => index > 0 && ends[index - 1]! - end < EDGE_TOLERANCE)
  return shared ?? area.edge ?? right(area)
}

/** Says whether a line goes on with the paragraph above it. */
function continues(paragraph: Line[], line: Line, area: Area): boolean {
  const last = paragraph.at(-1)!
  const [first] = paragraph
  const pitch = line.baseline - last.baseline
  const usual = paragraph.length > 1 ? last.baseline - paragraph.at(-2)!.baseline : last.size * 1.75
  if (Math.abs(line.size - last.size) > last.size * 0.12 || pitch > usual * 1.12 + 0.5) return false
  if (BULLET.test(textOf(line))) return false

  const text = textOf(first!)
  const hanging = BULLET.test(text)
  const indented = line.x - last.x > line.size * 0.9 && paragraph.length > 1
  const centred = Math.abs(line.x + line.width / 2 - (last.x + last.width / 2)) < 3 && Math.abs(line.x - last.x) > 3
  if (indented && !hanging && !centred) return false
  // A line that stops early, with room for the next word, ends its paragraph.
  const room = (centred ? right(area) : edgeOf([...paragraph, line], area)) - right(last)
  const [nextWord = ''] = textOf(line).split(' ')
  return room < (nextWord.length + 1) * line.size * 0.55 + 2
}

function textOf(line: Line): string {
  const runs: Run[] = []
  addLine(runs, line)
  return runs.map(({ text }) => text).join('')
}

function levelOf(lines: Line[], bodySize: number): number | undefined {
  if (lines.length > 2) return undefined
  const ratio = lines[0]!.size / bodySize
  if (ratio > 1.7) return 1
  if (ratio > 1.35) return 2
  return ratio > 1.12 ? 3 : undefined
}

const pitchOf = (lines: Line[]): number =>
  lines.length > 1 ? (lines.at(-1)!.baseline - lines[0]!.baseline) / (lines.length - 1) : lines[0]!.size * SINGLE_PITCH

function makeParagraph(lines: Line[], area: Area, bodySize: number): Paragraph {
  const [first, second] = lines as [Line, Line | undefined]
  const align = alignOf(lines, area)
  const rest = second?.x ?? first.x
  const runs: Run[] = []
  lines.forEach((line, index) => {
    const next = lines[index + 1]
    addLine(runs, line, align === 'justify' && next !== undefined && line.pieces[0]!.natural !== undefined && breaksAlone(line, next))
  })

  const bullet = BULLET.exec(runs[0]!.text)
  const tabs: number[] = []
  if (bullet && rest - first.x > 3 && align !== 'center') {
    // Marks of a list hang to the left of its text.
    runs[0]!.text = `${bullet[1]!}\t${runs[0]!.text.slice(bullet[0].length)}`
    tabs.push(rest - area.x)
  }
  const aligned = align === 'center' || align === 'right'
  // Text that is not justified may still turn at the edge of its column.
  const edge = align === 'justify' ? 0 : (area.edge ?? Infinity)
  const slack = align === 'left' ? SLACK : 0
  return {
    kind: 'text',
    runs,
    align,
    before: 0,
    indent: aligned ? 0 : Math.max(0, rest - area.x),
    indentRight: aligned ? 0 : Math.max(0, right(area) - Math.max(edge, ...lines.map(right)) - slack),
    firstLine: aligned ? 0 : first.x - Math.max(rest, area.x),
    pitch: pitchOf(lines),
    tabs,
    level: levelOf(lines, bodySize),
  }
}

/** A row with wide gaps, such as a name and its price. The gaps become tabs. */
function makeRow(lines: Line[], area: Area): Paragraph {
  const runs: Run[] = []
  lines.forEach((line, index) => {
    const cell: Run[] = []
    addLine(cell, line)
    cell.forEach((run, position) => pushRun(runs, index > 0 && position === 0 ? { ...run, text: `\t${run.text}` } : run))
  })
  return { kind: 'text', runs, align: 'left', before: 0, indent: Math.max(0, lines[0]!.x - area.x), indentRight: 0, firstLine: 0, pitch: Math.max(...lines.map(({ size }) => size)) * SINGLE_PITCH, tabs: lines.slice(1).map(({ x }) => x - area.x) }
}

/** Turns lines into paragraphs, each one with the room that Word will give it. */
export function paragraphsOf(lines: Line[], column: Area, bodySize: number): { block: Paragraph; box: Box }[] {
  const area = { ...column, edge: sharedEdge(lines) }
  const rows: Line[][] = []
  for (const line of lines.toSorted((a, b) => a.baseline - b.baseline || a.x - b.x)) {
    const row = rows.at(-1)
    if (row && Math.abs(row[0]!.baseline - line.baseline) < line.size * 0.35) row.push(line)
    else rows.push([line])
  }

  const result: { block: Paragraph; box: Box }[] = []
  const add = (block: Paragraph, from: Line[], count: number) => {
    const { x, width } = unite(from)
    result.push({ block, box: { x, y: from[0]!.baseline - block.pitch * ASCENT, width, height: block.pitch * count } })
  }
  let open: Line[] = []
  const close = () => {
    if (open.length) add(makeParagraph(open, area, bodySize), open, open.length)
    open = []
  }
  for (const row of rows) {
    const [line] = row as [Line]
    if (row.length > 1 || (open.length && !continues(open, line, area))) close()
    if (row.length > 1) add(makeRow(row.toSorted((a, b) => a.x - b.x), area), row, 1)
    else open.push(line)
  }
  close()
  return result
}

function makeTable(grid: Grid, page: PageContent, bodySize: number): Table {
  let overflow = 0
  const cells = grid.cells.map(({ box }) => {
    const inside = page.texts.filter(({ x, y, width, size }) => contains(box, x + width / 2, y - size * 0.3))
    const padding = 4
    const area = { x: box.x + padding, width: box.width - 2 * padding }
    const items = paragraphsOf(linesOf(settle(inside)), area, bodySize)
    const { blocks } = place(items, area, box.y)
    const needed = items.reduce((sum, item, index) => sum + item.box.height + (blocks[index] as Paragraph).before, 0)
    overflow = Math.max(overflow, needed - box.height)
    const shade = page.fills.findLast((fill) => contains(fill, box.x + box.width / 2, box.y + box.height / 2) && fill.width < page.width * 0.95)
    return { paragraphs: blocks as Paragraph[], shade: shade?.color }
  })
  return { kind: 'table', before: 0, indent: 0, grid, cells, overflow }
}

/** Marks the text that has a line just under it. */
function underline(texts: TextPiece[], lines: Box[]): TextPiece[] {
  return texts.map((text) => {
    const under = lines.some((line) => line.height < 2 && line.y > text.y - 1 && line.y < text.y + text.size * 0.3 && line.x < text.x + 2 && right(line) > right(text) - 2)
    return under ? { ...text, underline: true } : text
  })
}

const isLight = (color: string): boolean => /^[c-f].[c-f].[c-f].$/i.test(color)

/** Keeps the colour behind a text. Light text without one could not be read on white paper. */
function shade(texts: TextPiece[], fills: PageContent['fills'], page: PageContent): TextPiece[] {
  const behind = fills.filter(({ width, height }) => width * height < page.width * page.height * 0.5)
  return texts.map((text) => {
    const color = behind.findLast((fill) => contains(fill, text.x + text.width / 2, text.y - text.size * 0.3))?.color
    if (color && color.toLowerCase() !== 'ffffff') return { ...text, shade: color }
    return isLight(text.color) ? { ...text, color: '000000' } : text
  })
}

/** Says whether a picture has text or another picture at its side. */
const floats = (picture: Picture, neighbours: Box[]): boolean =>
  neighbours.some((other) => other !== picture && other.y < bottom(picture) - 1 && bottom(other) > picture.y + 1)

/** Rebuilds the structure of a page: columns, paragraphs, tables and pictures. */
export function layOut(page: PageContent): PageLayout {
  const grids = findTables(page.lines)
  const texts = underline(page.texts, page.lines)
  const inTable = ({ x, y, width, size }: TextPiece) => grids.some(({ box }) => contains(box, x + width / 2, y - size * 0.3))
  const lines = linesOf(settle(shade(texts.filter((text) => !inTable(text)), page.fills, page)))
  const bodySize = median(texts.flatMap(({ text, size }) => Array.from({ length: Math.ceil(text.length / 10) }, () => size))) || 11

  const isUnderText = (line: Box) => page.texts.some((text) => text.x < right(line) && right(text) > line.x && line.y > text.y - 1 && line.y < text.y + text.size * 0.3)
  const rules = page.lines.filter((line) => line.width > MIN_RULE && !grids.some(({ box }) => contains(box, line.x + line.width / 2, line.y)) && !isUnderText(line))
  const boxes: Box[] = [...lines, ...rules, ...grids.map(({ box }) => box), ...page.pictures]
  const all = boxes.length ? unite(boxes) : { x: LARGEST_MARGIN, y: LARGEST_MARGIN, width: page.width - 2 * LARGEST_MARGIN, height: 0 }
  const left = Math.max(0, all.x)
  const top = Math.max(0, all.y)
  const margin = {
    left,
    top,
    right: Math.max(0, Math.min(page.width - right(all), Math.max(left, LARGEST_MARGIN / 2))),
    bottom: Math.max(0, Math.min(page.height - bottom(all), BOTTOM_MARGIN)),
  }
  const area = { x: left, width: page.width - margin.right - left }

  const others = [
    ...rules.map((line) => ({ box: line, block: { kind: 'rule', before: 0, indent: 0, indentRight: 0, thickness: Math.max(line.height, 0.5), color: line.color } as Block })),
    ...grids.map((grid) => ({ box: grid.box, block: makeTable(grid, { ...page, texts }, bodySize) as Block })),
    ...page.pictures.map((picture) => ({ box: picture as Box, block: { kind: 'picture', before: 0, indent: 0, picture, floating: false } as Block })),
  ]
  const middle = area.x + area.width / 2
  const wide = others.filter(({ box }) => box.x < middle - COLUMN_GAP && right(box) > middle + COLUMN_GAP).map(({ box }) => box)
  const bands = bandsOf(lines, wide)
  let end = top
  let tangled = false
  const placed = bands.map((band, index) => {
    const start = end
    const limit = index === bands.length - 1 ? Infinity : Math.min(...bands[index + 1]!.lines.map(({ y }) => y))
    const areas = band.gutter ? splitArea(area, band.gutter) : [area]
    const columns = areas.map((column, position) => {
      const inColumn = ({ x, width }: Box) => areas.length === 1 || (x + width / 2 < right(column) + COLUMN_GAP / 2 && (position === 0 || x + width / 2 > column.x))
      const own = band.lines.filter(inColumn)
      const neighbours = [...own, ...page.pictures.filter(inColumn)]
      const items = [
        ...paragraphsOf(own, column, bodySize),
        ...others
          .filter(({ box }) => box.y >= (index === 0 ? -Infinity : start - 1) && box.y < limit && inColumn(box))
          .map(({ box, block }) => ({ box, block: block.kind === 'picture' ? { ...block, floating: floats(block.picture, neighbours) } : block })),
      ].toSorted((a, b) => a.box.y - b.box.y)
      const tables = items.filter(({ block }) => block.kind === 'table')
      const { blocks, drift } = place(items, column, start)
      const beside = own.filter((line) => tables.some(({ box }) => line.y < bottom(box) - 2 && bottom(line) > box.y + 2))
      tangled ||= drift > DRIFT || beside.length >= MIN_BESIDE
      end = Math.max(end, ...items.map(({ box }) => bottom(box)))
      return { width: column.width, blocks }
    })
    const before = Math.min(...columns.map(({ blocks }) => blocks[0]?.before ?? Infinity))
    if (!Number.isFinite(before)) return { before: 0, columns, gap: band.gutter?.width ?? 0 }
    for (const { blocks } of columns) if (blocks[0]) blocks[0] = { ...blocks[0], before: blocks[0].before - before }
    return { before, columns, gap: band.gutter?.width ?? 0 }
  })
  return { width: page.width, height: page.height, margin, bands: placed, tangled }
}

const splitArea = (area: Area, gutter: { x: number; width: number }): Area[] => [
  { x: area.x, width: gutter.x - area.x },
  { x: gutter.x + gutter.width, width: right(area) - gutter.x - gutter.width },
]

/** Writes the empty space above each block, once all of them are in order. `drift` is how far a block ends up below its place. */
export function place(items: { box: Box; block: Block }[], area: Area, top: number): { blocks: Block[]; drift: number } {
  let end = top
  let drift = 0
  const blocks = items.map(({ box, block }): Block => {
    if (block.kind === 'picture' && block.floating) return block
    const before = Math.max(0, box.y - end)
    end += before + box.height + (block.kind === 'table' ? block.overflow : 0)
    drift = Math.max(drift, end - bottom(box))
    if (block.kind === 'text') return { ...block, before }
    const indent = Math.max(0, box.x - area.x)
    return block.kind === 'rule' ? { ...block, before, indent, indentRight: Math.max(0, right(area) - right(box)) } : { ...block, before, indent }
  })
  return { blocks, drift }
}
