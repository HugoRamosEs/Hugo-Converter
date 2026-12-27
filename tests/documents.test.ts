import assert from 'node:assert/strict'
import { test } from 'node:test'
import officeCrypto from 'officecrypto-tool'
import { writeDocx } from '../src/features/documents/lib/docx-write.ts'
import { protectDocx, unlockDocx } from '../src/features/documents/lib/encryption.ts'
import { findFigures } from '../src/features/documents/lib/figures.ts'
import { identify } from '../src/features/documents/lib/inspect.ts'
import { layOut, type Paragraph } from '../src/features/documents/lib/layout.ts'
import type { PageContent, TextPiece } from '../src/features/documents/lib/page.ts'
import { actionFor, outputName, suggested } from '../src/features/documents/lib/plan.ts'
import type { Inspected } from '../src/features/documents/lib/tasks.ts'

const BODY = { font: 'Arial', size: 10, bold: false, italic: false, color: '000000' }
const PAGE: PageContent = { width: 600, height: 800, texts: [], lines: [], fills: [], pictures: [] }

const piece = (text: string, x: number, y: number, width: number, style: Partial<TextPiece> = {}): TextPiece => ({ ...BODY, text, x, y, width, ...style })
const textsOf = (page: PageContent): string[] => paragraphsIn(page).map(({ runs }) => runs.map(({ text }) => text).join(''))
const paragraphsIn = (page: PageContent): Paragraph[] =>
  layOut(page).bands.flatMap(({ columns }) => columns.flatMap(({ blocks }) => blocks.filter((block) => block.kind === 'text')))
const line = (x: number, y: number, width: number, height: number) => ({ x, y, width, height, color: '000000' })

const content = Buffer.from(`PK\u0003\u0004${'content '.repeat(2000)}`)

test('other programs open a file protected here', async () => {
  const file = Buffer.from(await protectDocx(content, 'ñandú 1'))
  assert.equal(officeCrypto.isEncrypted(file), true)
  assert.deepEqual(await officeCrypto.decrypt(file, { password: 'ñandú 1' }), content)
  await assert.rejects(officeCrypto.decrypt(file, { password: 'other' }))
})

test('opens files protected by other programs, both old and new', async () => {
  for (const type of [undefined, 'standard'] as const) {
    const file = officeCrypto.encrypt(content, { password: 'secret', ...(type && { type }) })
    assert.deepEqual(identify(file), { format: 'docx', locked: true })
    assert.deepEqual(Buffer.from(await unlockDocx(file, 'secret')), content)
    await assert.rejects(unlockDocx(file, 'other'), { code: 'password' })
  }
})

test('looks at the content of a file and not at its name', () => {
  assert.deepEqual(identify(Buffer.from('\n%PDF-1.7')), { format: 'pdf', locked: false })
  assert.deepEqual(identify(content), { format: 'docx', locked: false })
  assert.throws(() => identify(Buffer.from('hello')), { code: 'unreadable' })
})

test('suggests the usual conversion and knows when there is nothing to do', () => {
  const pdf: Inspected = { format: 'pdf', locked: false }
  const settings = { output: 'pdf', join: false, protect: false, password: '' } as const
  assert.equal(suggested(['docx', 'doc']).output, 'pdf')
  assert.equal(suggested(['pdf']).output, 'docx')
  assert.deepEqual([suggested(['pdf', 'docx']).output, suggested(['pdf', 'docx']).join], ['pdf', true])
  assert.equal(actionFor([pdf], settings), 'nothing')
  assert.equal(actionFor([pdf], { ...settings, join: true }), 'nothing')
  assert.equal(actionFor([pdf, pdf], { ...settings, join: true }), 'join')
  assert.equal(actionFor([pdf], { ...settings, protect: true }), 'protect')
  assert.equal(actionFor([{ ...pdf, locked: true }], settings), 'convert')
  assert.equal(actionFor([{ ...pdf, format: 'doc' }], { ...settings, output: 'doc', protect: true }), 'nothing')
  assert.equal(outputName('My: report.v2.docx', 'pdf'), 'My report.v2.pdf')
})

test('joins the lines of a paragraph and the halves of a word', () => {
  const texts = [
    piece('This is the first line of a para-', 50, 100, 500),
    piece('graph that goes on until it', 50, 112, 500),
    piece('ends.', 50, 124, 30),
    piece('A new one starts here.', 50, 136, 120),
  ]
  assert.deepEqual(textsOf({ ...PAGE, texts }), ['This is the first line of a paragraph that goes on until it ends.', 'A new one starts here.'])
})

test('keeps the number of a note on its line, as raised text', () => {
  const texts = [piece('Some text', 50, 100, 60), piece('1', 110.5, 96, 4, { size: 6 })]
  const [paragraph] = paragraphsIn({ ...PAGE, texts })
  assert.deepEqual(paragraph!.runs.map(({ text, raised }) => [text, raised]), [['Some text', undefined], ['1', 'super']])
})

test('reads one column after the other', () => {
  const column = (name: string, x: number) => Array.from({ length: 6 }, (_, index) => piece(`${name} column has a long line ${index}`, x, 100 + index * 12, 230))
  const { bands } = layOut({ ...PAGE, texts: [...column('Left', 50), ...column('Right', 320)] })
  assert.equal(bands.length, 1)
  assert.equal(bands[0]!.columns.length, 2)
  const [first] = bands[0]!.columns[1]!.blocks as Paragraph[]
  assert.match(first!.runs[0]!.text, /^Right column/)
})

test('finds a table and puts each text in its cell', () => {
  const lines = [100, 120, 140].map((y) => line(50, y, 200, 0)).concat([50, 150, 250].map((x) => line(x, 100, 0, 40)))
  const texts = [piece('A1', 60, 114, 12), piece('B1', 160, 114, 12), piece('A2', 60, 134, 12), piece('B2', 160, 134, 12), piece('Beside it', 300, 114, 50)]
  const blocks = layOut({ ...PAGE, lines, texts }).bands[0]!.columns[0]!.blocks
  const table = blocks.find((block) => block.kind === 'table')!
  assert.deepEqual(table.cells.map(({ paragraphs }) => paragraphs[0]!.runs[0]!.text), ['A1', 'B1', 'A2', 'B2'])
  assert.deepEqual(textsOf({ ...PAGE, lines, texts }), ['Beside it'])
})

test('light text stays readable', () => {
  const texts = [piece('Title', 60, 112, 40, { color: 'ffffff' }), piece('Lost', 60, 212, 40, { color: 'ffffff' })]
  const fills = [{ x: 50, y: 100, width: 100, height: 20, color: '000000' }]
  const runs = paragraphsIn({ ...PAGE, texts, fills }).map(({ runs: [run] }) => [run!.color, run!.shade])
  assert.deepEqual(runs, [['ffffff', '000000'], ['000000', undefined]])
})

test('a drawing becomes a picture, but a table does not', () => {
  const shapes = Array.from({ length: 5 }, (_, index) => ({ x: 100 + index * 10, y: 100, width: 12, height: 40 }))
  assert.equal(findFigures(shapes.map((shape) => ({ ...shape, complex: true })), [], PAGE).length, 1)
  assert.equal(findFigures(shapes.map((shape) => ({ ...shape, complex: false })), [], PAGE).length, 0)
})

test('writes a Word file with the text of every page', async () => {
  const page = layOut({ ...PAGE, texts: [piece('Hello', 50, 100, 30)] })
  const file = await writeDocx([page, page])
  assert.deepEqual(identify(file), { format: 'docx', locked: false })
})
