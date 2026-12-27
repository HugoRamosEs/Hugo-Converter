import {
  AlignmentType,
  BorderStyle,
  Column,
  ColumnBreak,
  Document,
  ExternalHyperlink,
  HorizontalPositionRelativeFrom,
  ImageRun,
  type ISectionOptions,
  LineRuleType,
  Packer,
  Paragraph as WordParagraph,
  type ParagraphChild,
  SectionType,
  ShadingType,
  Table as WordTable,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  TextWrappingSide,
  TextWrappingType,
  VerticalMergeType,
  VerticalPositionRelativeFrom,
  WidthType,
} from 'docx'
import type { Block, Figure, PageLayout, Paragraph, Rule, Run, Table } from './layout.ts'

// Word measures in twentieths of a point, and drawings in EMU.
const twips = (points: number): number => Math.round(points * 20)
const emu = (points: number): number => Math.round(points * 12_700)
const pixels = (points: number): number => (points * 96) / 72

const ALIGN = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED }
const LINE = { style: BorderStyle.SINGLE, size: 4, color: '808080' }

function toRuns(runs: Run[]): ParagraphChild[] {
  return runs.flatMap(({ text, font, size, bold, italic, color, underline, link, raised, shade }): ParagraphChild[] => {
    const parts = text.split('\t')
    const children = parts.flatMap((part, index) => {
      const position = { superScript: raised === 'super', subScript: raised === 'sub' }
      const run = new TextRun({ text: part, font, size: Math.round(size * 2), bold, italics: italic, color, underline: underline ? {} : undefined, shading: shade ? { type: ShadingType.CLEAR, color: 'auto', fill: shade } : undefined, ...position })
      return index === 0 ? [run] : [new TextRun({ text: '\t' }), run]
    })
    return link ? [new ExternalHyperlink({ link, children })] : children
  })
}

function toParagraph({ runs, align, before, indent, indentRight, firstLine, pitch, tabs, level }: Paragraph): WordParagraph {
  return new WordParagraph({
    children: toRuns(runs),
    alignment: ALIGN[align],
    spacing: { before: twips(before), after: 0, line: twips(pitch), lineRule: LineRuleType.EXACT },
    indent: { left: twips(indent), right: twips(indentRight), ...(firstLine < 0 ? { hanging: twips(-firstLine) } : { firstLine: twips(firstLine) }) },
    tabStops: tabs.map((position) => ({ type: TabStopType.LEFT, position: twips(position) })),
    outlineLevel: level === undefined ? undefined : level - 1,
  })
}

function toPicture({ picture, before, indent, floating }: Figure): WordParagraph {
  const { data, type, x, y, width, height } = picture
  const image = new ImageRun({
    type,
    data,
    transformation: { width: pixels(width), height: pixels(height) },
    floating: floating && {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: emu(x) },
      verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: emu(y) },
      behindDocument: floating === 'behind',
      wrap: floating === 'behind' ? { type: TextWrappingType.NONE } : { type: TextWrappingType.SQUARE, side: TextWrappingSide.BOTH_SIDES },
    },
  })
  // The paragraph that holds a floating picture must take no room.
  const spacing = floating ? { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT } : { before: twips(before), after: 0 }
  return new WordParagraph({ children: [image], spacing, indent: { left: twips(floating ? 0 : indent) } })
}

function toTable({ grid, cells, indent }: Table): WordTable {
  const { columns, rows } = grid
  const widths = columns.slice(1).map((edge, index) => twips(edge - columns[index]!))
  return new WordTable({
    layout: TableLayoutType.FIXED,
    columnWidths: widths,
    width: { size: widths.reduce((sum, width) => sum + width, 0), type: WidthType.DXA },
    indent: { size: twips(indent), type: WidthType.DXA },
    margins: { left: 80, right: 80 },
    borders: { top: LINE, bottom: LINE, left: LINE, right: LINE, insideHorizontal: LINE, insideVertical: LINE },
    rows: rows.slice(1).map((edge, row) => new TableRow({
      height: { value: twips(edge - rows[row]!), rule: 'atLeast' },
      children: grid.cells.flatMap((cell, index) => {
        if (row < cell.row || row >= cell.row + cell.rowSpan) return []
        const { paragraphs, shade } = cells[index]!
        const first = row === cell.row
        const merge = first ? VerticalMergeType.RESTART : VerticalMergeType.CONTINUE
        return new TableCell({
          columnSpan: cell.columnSpan,
          verticalMerge: cell.rowSpan > 1 ? merge : undefined,
          width: { size: twips(cell.box.width), type: WidthType.DXA },
          shading: shade ? { type: ShadingType.CLEAR, color: 'auto', fill: shade } : undefined,
          children: first && paragraphs.length ? paragraphs.map((paragraph) => toParagraph(paragraph)) : [new WordParagraph({ spacing: { before: 0, after: 0 } })],
        })
      }),
    })),
  })
}

const toRule = ({ before, indent, indentRight, thickness, color }: Rule): WordParagraph =>
  new WordParagraph({
    spacing: { before: twips(before), after: 0, line: 20, lineRule: LineRuleType.EXACT },
    indent: { left: twips(indent), right: twips(indentRight) },
    // Borders are measured in eighths of a point.
    border: { top: { style: BorderStyle.SINGLE, size: Math.round(thickness * 8), color } },
  })

/** Empty line of a given height. */
const space = (height: number, ...children: ParagraphChild[]): WordParagraph =>
  new WordParagraph({ children, spacing: { before: 0, after: 0, line: Math.max(20, twips(height)), lineRule: LineRuleType.EXACT } })

function toBlocks(block: Block): (WordParagraph | WordTable)[] {
  if (block.kind === 'text') return [toParagraph(block)]
  if (block.kind === 'picture') return [toPicture(block)]
  if (block.kind === 'rule') return [toRule(block)]
  // Word puts no space above a table, so an empty line of that height goes first.
  return [space(block.before), toTable(block)]
}

function toSections({ width, height, margin, bands }: PageLayout, first: boolean): ISectionOptions[] {
  return bands.map(({ columns, gap }, index) => ({
    properties: {
      type: index === 0 && !first ? SectionType.NEXT_PAGE : SectionType.CONTINUOUS,
      page: {
        size: { width: twips(width), height: twips(height) },
        margin: { top: twips(margin.top), right: twips(margin.right), bottom: twips(margin.bottom), left: twips(margin.left), header: 0, footer: 0 },
      },
      column: columns.length > 1 ? { count: columns.length, equalWidth: false, children: columns.map((column, position) => new Column({ width: twips(column.width), space: position === 0 ? twips(gap) : 0 })) } : undefined,
    },
    children: columns.flatMap(({ blocks }, position) => {
      const children = blocks.flatMap(toBlocks)
      return position > 0 ? [space(0, new ColumnBreak()), ...children] : children
    }).concat(space(bands[index + 1]?.before ?? 0)),
  }))
}

/** Writes a Word file that looks like the pages. */
export async function writeDocx(pages: PageLayout[]): Promise<Uint8Array<ArrayBuffer>> {
  const document = new Document({
    creator: 'Hugo Converter',
    sections: pages.flatMap((page, index) => toSections(page, index === 0)),
  })
  return new Uint8Array(await Packer.toArrayBuffer(document))
}
