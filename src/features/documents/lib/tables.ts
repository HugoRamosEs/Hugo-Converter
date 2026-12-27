import { bottom, contains, right, type Box } from './page.ts'

const TOUCH = 3

export interface TableCell {
  column: number
  row: number
  columnSpan: number
  rowSpan: number
  box: Box
}

export interface Grid {
  box: Box
  columns: number[]
  rows: number[]
  cells: TableCell[]
}

const isVertical = ({ width, height }: Box): boolean => height > width

const touch = (a: Box, b: Box): boolean => a.x <= right(b) + TOUCH && b.x <= right(a) + TOUCH && a.y <= bottom(b) + TOUCH && b.y <= bottom(a) + TOUCH

/** Groups the lines that touch each other. */
function groupsOf(lines: Box[]): Box[][] {
  const groups: Box[][] = []
  const left = new Set(lines)
  for (const first of lines) {
    if (!left.delete(first)) continue
    const group = [first]
    // The group grows while it is walked.
    for (const line of group) {
      for (const other of left) {
        if (!touch(line, other)) continue
        left.delete(other)
        group.push(other)
      }
    }
    groups.push(group)
  }
  return groups
}

/** Joins positions that are almost the same. */
function edgesOf(values: number[]): number[] {
  const edges: number[] = []
  for (const value of values.toSorted((a, b) => a - b)) if (value - (edges.at(-1) ?? -Infinity) > TOUCH) edges.push(value)
  return edges
}

/** Finds the tables that are drawn with lines. */
export function findTables(lines: Box[]): Grid[] {
  return groupsOf(lines).flatMap((group) => {
    const verticals = group.filter(isVertical)
    const horizontals = group.filter((line) => !isVertical(line))
    const columns = edgesOf(verticals.map(({ x, width }) => x + width / 2))
    const rows = edgesOf(horizontals.map(({ y, height }) => y + height / 2))
    // Fewer lines are a frame or an underline.
    if (columns.length < 2 || rows.length < 2 || (columns.length === 2 && rows.length === 2)) return []
    const [x, y] = [columns[0]!, rows[0]!]
    return [{ box: { x, y, width: columns.at(-1)! - x, height: rows.at(-1)! - y }, columns, rows, cells: cellsOf(columns, rows, verticals, horizontals) }]
  })
}

const near = (lines: Box[], x: number, y: number): boolean =>
  lines.some((line) => contains({ x: line.x - TOUCH, y: line.y - TOUCH, width: line.width + 2 * TOUCH, height: line.height + 2 * TOUCH }, x, y))

const middle = (edges: number[], index: number): number => (edges[index]! + edges[index + 1]!) / 2

/** Counts from 1 while `goesOn` is true. */
function spanWhile(goesOn: (span: number) => boolean): number {
  let span = 1
  while (goesOn(span)) span++
  return span
}

/** Where a line is missing between two places of the grid, the cell goes on. */
function cellsOf(columns: number[], rows: number[], verticals: Box[], horizontals: Box[]): TableCell[] {
  const [lastColumn, lastRow] = [columns.length - 1, rows.length - 1]
  const taken = new Set<number>()
  const place = (column: number, row: number): number => row * lastColumn + column
  const cells: TableCell[] = []

  for (let index = 0; index < lastColumn * lastRow; index++) {
    if (taken.has(index)) continue
    const column = index % lastColumn
    const row = Math.floor(index / lastColumn)
    const columnSpan = spanWhile((span) => column + span < lastColumn && !taken.has(index + span) && !near(verticals, columns[column + span]!, middle(rows, row)))
    const rowSpan = spanWhile((span) => row + span < lastRow && !near(horizontals, middle(columns, column), rows[row + span]!))
    for (let offset = 0; offset < columnSpan * rowSpan; offset++) taken.add(place(column + (offset % columnSpan), row + Math.floor(offset / columnSpan)))
    const [x, y] = [columns[column]!, rows[row]!]
    cells.push({ column, row, columnSpan, rowSpan, box: { x, y, width: columns[column + columnSpan]! - x, height: rows[row + rowSpan]! - y } })
  }
  return cells
}
