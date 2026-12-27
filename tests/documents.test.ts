import assert from 'node:assert/strict'
import { test } from 'node:test'
import { strToU8, zipSync } from 'fflate'
import officeCrypto from 'officecrypto-tool'
import { writeDocx } from '../src/features/documents/lib/docx-write.ts'
import { openDocx, WORD } from '../src/features/documents/lib/docx-file.ts'
import { joinDocx } from '../src/features/documents/lib/docx-join.ts'
import { protectDocx, unlockDocx } from '../src/features/documents/lib/encryption.ts'
import { framesOf } from '../src/features/documents/lib/exact.ts'
import { findFigures } from '../src/features/documents/lib/figures.ts'
import { identify } from '../src/features/documents/lib/inspect.ts'
import { layOut, type Paragraph } from '../src/features/documents/lib/layout.ts'
import type { PageContent, TextPiece } from '../src/features/documents/lib/page.ts'
import { actionFor, joinedName, needsEngine, outputName, suggested } from '../src/features/documents/lib/plan.ts'
import type { Inspected } from '../src/features/documents/lib/tasks.ts'
import { parseXml, writeXml } from '../src/features/documents/lib/xml.ts'
import { MAX_ZOOM, MIN_ZOOM, stepZoom, wheelZoom } from '../src/features/documents/lib/zoom.ts'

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
  const settings = { output: 'pdf', join: false, name: '', protect: false, password: '' } as const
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

test('joins in any format, with the name that was written', () => {
  const settings = { output: 'docx', join: true, name: '', protect: false, password: '' } as const
  assert.equal(actionFor([{ format: 'pdf', locked: false }, { format: 'docx', locked: false }], settings), 'join')
  assert.equal(needsEngine([{ format: 'pdf', locked: false }, { format: 'docx', locked: false }], settings), false)
  assert.equal(needsEngine([{ format: 'docx', locked: false }, { format: 'docx', locked: false }], { ...settings, output: 'doc' }), true)
  assert.equal(joinedName(settings, 'Joined'), 'Joined.docx')
  assert.equal(joinedName({ ...settings, name: ' Report 2.5: May.pdf ' }, 'Joined'), 'Report 2.5 May.docx')
})

test('what is not changed in an XML file stays the same', () => {
  const source = '<?xml version="1.0"?>\n<!-- a > b --><w:a x="1 > 0" y="&quot;"><b/> text &amp; <![CDATA[<c>]]></w:a>'
  assert.equal(writeXml(parseXml(source)), source)
  assert.throws(() => parseXml('<a><b></a>'))
})

test('joins the lines of a paragraph and marks where a word was broken', () => {
  const texts = [
    piece('This is the first line of a para-', 50, 100, 500),
    piece('graph that goes on until it', 50, 112, 500),
    piece('ends.', 50, 124, 30),
    piece('A new one starts here.', 50, 136, 120),
  ]
  assert.deepEqual(textsOf({ ...PAGE, texts }), ['This is the first line of a para\u00adgraph that goes on until it ends.', 'A new one starts here.'])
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

test('makes each line as wide as in the PDF, whatever the font of Word', () => {
  const texts = [piece('Wide text', 50, 100, 45, { natural: 54, space: 3 }), piece('far', 104, 100, 15, { natural: 15, space: 3 })]
  const [paragraph] = paragraphsIn({ ...PAGE, texts })
  assert.deepEqual(paragraph!.runs.map(({ text, spacing }) => [text, spacing]), [['Wide text', -1], [' ', 6], ['far', undefined]])
})

test('leaves a justified line alone when Word breaks it at the same word', () => {
  const texts = [100, 112, 124].map((y) => piece('Justified lines of a long text', 50, y, 200, { natural: 190, space: 3 }))
  assert.equal(paragraphsIn({ ...PAGE, texts })[0]!.runs[0]!.spacing, undefined)
})

test('a form keeps every line in its place', () => {
  const lines = [100, 150, 200].map((y) => line(50, y, 200, 0)).concat([50, 150, 250].map((x) => line(x, 100, 0, 100)))
  const texts = [120, 135, 150, 165].map((y) => piece('Beside the table', 300, y, 80))
  assert.equal(layOut({ ...PAGE, lines, texts }).tangled, true)
  assert.equal(layOut({ ...PAGE, texts }).tangled, false)
  const frames = framesOf({ ...PAGE, lines, texts: [...texts, piece('Away', 60, 420, 30), piece('∑', 60, 500, 9, { sign: true })] })
  assert.deepEqual(frames.map(({ x, paragraphs }) => [x, paragraphs.length]), [[300, 4], [60, 1]])
})

test('writes a Word file with the text of every page', async () => {
  const page = layOut({ ...PAGE, texts: [piece('Hello', 50, 100, 30)] })
  const background = { x: 0, y: 0, width: 600, height: 800, data: new Uint8Array(8), type: 'png' as const }
  const file = await writeDocx([page, { width: 600, height: 800, background, frames: framesOf({ ...PAGE, texts: [piece('Hello', 50, 100, 30)] }) }])
  assert.deepEqual(identify(file), { format: 'docx', locked: false })
})

const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const relations = (...items: [string, string, string][]): string =>
  `<Relationships>${items.map(([id, kind, target]) => `<Relationship Id="${id}" Type="${R}/${kind}" Target="${target}"/>`).join('')}</Relationships>`

/** Small Word file with a style, a list, a note, a header and a link to a place of the document. */
function wordFile(name: string, size: number) {
  const xmlns = `xmlns:w="${WORD}" xmlns:r="${R}"`
  const parts = {
    '[Content_Types].xml': '<Types><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>',
    '_rels/.rels': relations(['rId1', 'officeDocument', 'word/document.xml']),
    'word/_rels/document.xml.rels': relations(['rId1', 'styles', 'styles.xml'], ['rId2', 'numbering', 'numbering.xml'], ['rId3', 'footnotes', 'footnotes.xml'], ['rId4', 'header', 'header1.xml']),
    'word/styles.xml': `<w:styles ${xmlns}><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:sz w:val="${size}"/></w:rPr></w:style></w:styles>`,
    'word/numbering.xml': `<w:numbering ${xmlns}><w:abstractNum w:abstractNumId="0"/><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
    'word/footnotes.xml': `<w:footnotes ${xmlns}><w:footnote w:type="separator" w:id="0"/><w:footnote w:id="1"><w:p/></w:footnote></w:footnotes>`,
    'word/header1.xml': `<w:hdr ${xmlns}><w:p><w:r><w:t>Header ${name}</w:t></w:r></w:p></w:hdr>`,
    'word/document.xml': `<w:document ${xmlns}><w:body><w:p><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr><w:bookmarkStart w:id="1" w:name="start"/><w:r><w:t>${name}</w:t><w:footnoteReference w:id="1"/></w:r><w:bookmarkEnd w:id="1"/><w:hyperlink w:anchor="start"/></w:p><w:sectPr><w:headerReference w:type="default" r:id="rId4"/><w:type w:val="continuous"/></w:sectPr></w:body></w:document>`,
  }
  return openDocx(zipSync(Object.fromEntries(Object.entries(parts).map(([path, text]) => [path, strToU8(text)]))))!
}

test('joined Word files keep their own style, list, note, header and links', () => {
  const file = openDocx(joinDocx([wordFile('one', 20), wordFile('two', 30)]))!
  const text = writeXml(file.root(file.main))
  const second = text.slice(text.indexOf('</w:p>') + 6)
  assert.match(text, /<w:p><w:pPr>.*<w:sectPr>.*<\/w:sectPr><\/w:pPr>.*one/)
  for (const expected of ['<w:pStyle w:val="Normal_2"/>', '<w:numId w:val="3"/>', '<w:footnoteReference w:id="3"/>', 'w:name="start_2"', 'w:anchor="start_2"', '<w:type w:val="nextPage"/>']) assert.ok(second.includes(expected), expected)

  assert.match(writeXml(file.root(file.part('styles')!)), /Normal_2.*<w:sz w:val="30"\/>/)
  assert.match(writeXml(file.root(file.part('numbering')!)), /<w:abstractNum w:abstractNumId="2"\/><w:num w:numId="1">.*<w:num w:numId="3"><w:abstractNumId w:val="2"\/>/)
  const headers = file.relations(file.main).filter(({ kind }) => kind === 'header').map(({ target }) => writeXml(file.root(target)).includes('Header two'))
  assert.deepEqual(headers, [false, true])
})

test('a document without header does not repeat the one before', async () => {
  const plain = openDocx(await writeDocx([layOut({ ...PAGE, texts: [piece('Plain', 50, 100, 30)] })]))!
  const file = openDocx(joinDocx([wordFile('one', 20), plain]))!
  assert.match(writeXml(file.root(file.main)), /Plain.*<w:headerReference w:type="default" r:id="part2_header"\/>/)
})

test('zooms by steps and with the wheel, inside its limits', () => {
  assert.deepEqual([stepZoom(1, 1), stepZoom(1, -1), stepZoom(1.1, 1), stepZoom(1.1, -1)], [1.25, 0.75, 1.25, 1])
  assert.deepEqual([stepZoom(MAX_ZOOM, 1), stepZoom(MIN_ZOOM, -1)], [MAX_ZOOM, MIN_ZOOM])
  assert.ok(wheelZoom(1, -20) > 1 && wheelZoom(1, 20) < 1)
  assert.deepEqual([wheelZoom(1, -9999), wheelZoom(1, 9999)], [MAX_ZOOM, MIN_ZOOM])
})
