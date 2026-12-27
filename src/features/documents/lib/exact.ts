import { linesOf, paragraphsOf, place, type Line, type Paragraph } from './layout.ts'
import { bottom, right, unite, type Box, type PageContent } from './page.ts'

/** Text with a fixed place on the page. */
export interface Frame extends Box {
  paragraphs: Paragraph[]
}

/** Room for programs that measure a little wider. */
const SLACK = 2
/** Height of a line compared with its letters. Closer ones go in another frame. */
const PITCH = 1.1

/** Groups the lines that are under each other, with nothing drawn between them. */
function groupsOf(lines: Line[], rules: Box[]): Line[][] {
  const groups: Line[][] = []
  for (const line of lines.toSorted((a, b) => a.baseline - b.baseline || a.x - b.x)) {
    const above = groups.findLast((group) => {
      const last = group.at(-1)!
      const pitch = line.baseline - last.baseline
      if (pitch < line.size * PITCH || pitch > Math.max(last.size, line.size) * 1.6) return false
      if (Math.abs(line.x - last.x) > line.size * 3 && Math.abs(line.x + line.width / 2 - last.x - last.width / 2) > 3) return false
      return !rules.some((rule) => rule.y > last.baseline && rule.y < line.baseline - line.size * 0.5 && rule.x < right(line) && right(rule) > line.x)
    })
    if (above) above.push(line)
    else groups.push([line])
  }
  return groups
}

/** Keeps every line of a page where it is, for forms and other pages that are not prose. The signs stay in the background. */
export function framesOf(page: PageContent): Frame[] {
  const rules = page.lines.filter(({ width, height }) => width > height)
  return groupsOf(linesOf(page.texts.filter(({ sign }) => !sign)), rules).map((lines) => {
    const { x, width } = unite(lines)
    const items = lines.flatMap((line) => paragraphsOf([line], { x, width }, line.size))
    const y = items[0]!.box.y
    const paragraphs = place(items, { x, width }, y).blocks as Paragraph[]
    return { x, y, width: width + SLACK, height: Math.max(...items.map(({ box }) => bottom(box))) - y, paragraphs }
  })
}
