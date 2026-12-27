import { WORD, type WordFile } from './docx-file.ts'
import { pickStyles, putProperty, renameStyles, type Styles } from './docx-styles.ts'
import { themeFixer } from './docx-theme.ts'
import { childOf, element, elementsOf, isElement, walk, type XmlElement } from './xml.ts'

/** Parts with numbered notes, and what points to them. */
const NOTES = { footnotes: ['w:footnoteReference'], endnotes: ['w:endnoteReference'], comments: ['w:commentReference', 'w:commentRangeStart', 'w:commentRangeEnd'] }
type NoteKind = keyof typeof NOTES
const NOTE_KINDS = Object.keys(NOTES) as NoteKind[]
/** Parts that use the styles and lists of the document. */
const STYLED = new Set(['header', 'footer', 'numbering', ...NOTE_KINDS])
const BANDS = [['header', 'w:headerReference', 'w:hdr'], ['footer', 'w:footerReference', 'w:ftr']] as const
const NUMBERING_ORDER = ['w:numPicBullet', 'w:abstractNum', 'w:num']
/** Settings that go before the one for even pages. */
const BEFORE_EVEN = new Set(['w:defaultTabStop', 'w:autoHyphenation', 'w:consecutiveHyphenLimit', 'w:hyphenationZone', 'w:doNotHyphenateCaps', 'w:showEnvelope', 'w:summaryLength', 'w:clickAndTypeStyle', 'w:defaultTableStyle'])
const NAME_LIMIT = 40
/** Numbers kept for the drawings of each document. */
const DRAWINGS = 100_000

const bodyOf = (file: WordFile): XmlElement => childOf(file.root(file.main), 'w:body')!
const numberOf = (node: XmlElement, key: string): number => Number(node.attributes[key] ?? 0)
/** First number that is free. */
const nextId = (nodes: XmlElement[], key: string): number => nodes.reduce((highest, node) => Math.max(highest, numberOf(node, key)), 0) + 1
const partRoot = (file: WordFile, kind: string): XmlElement | undefined => {
  const path = file.part(kind)
  return path === undefined ? undefined : file.root(path)
}

function find(root: XmlElement, name: string): XmlElement[] {
  const found: XmlElement[] = []
  walk(root, (node) => {
    if (node.name === name) found.push(node)
  })
  return found
}

/** Paragraph that takes almost no room. */
const thinParagraph = (...properties: XmlElement[]): XmlElement =>
  element('w:p', {}, [element('w:pPr', {}, [element('w:spacing', { 'w:before': '0', 'w:after': '0', 'w:line': '20', 'w:lineRule': 'exact' }), ...properties])])

/** Adds nodes of another file, with the names that they use. */
function adopt(target: XmlElement, source: XmlElement, nodes: XmlElement['children'], parent = target): void {
  for (const [key, value] of Object.entries(source.attributes)) {
    if (!key.startsWith('xmlns')) continue
    target.attributes[key] ??= value
    // The same name can mean another thing there.
    if (target.attributes[key] !== value) for (const node of nodes) if (isElement(node)) node.attributes[key] = value
  }
  const ignorable = new Set([target, source].flatMap(({ attributes }) => attributes['mc:Ignorable']?.split(/\s+/) ?? []))
  if (ignorable.size) target.attributes['mc:Ignorable'] = [...ignorable].join(' ')
  parent.children.push(...nodes)
}

const evenPages = (file: WordFile): boolean => {
  const setting = childOf(partRoot(file, 'settings') ?? element(''), 'w:evenAndOddHeaders')
  return setting !== undefined && !['0', 'false', 'off'].includes(setting.attributes['w:val'] ?? '')
}

/** Headers of even pages are on or off for the whole file. Documents without them repeat the usual ones. */
function matchEvenPages(files: WordFile[]): void {
  const without = files.filter((file) => !evenPages(file))
  if (without.length === files.length) return
  for (const file of without) {
    for (const section of find(bodyOf(file), 'w:sectPr')) {
      const kept = section.children.filter((node) => !isElement(node) || node.attributes['w:type'] !== 'even')
      const usual = kept.filter(isElement).filter(({ attributes }) => attributes['w:type'] === 'default')
      section.children = [...usual.map(({ name, attributes }) => element(name, { ...attributes, 'w:type': 'even' })), ...kept]
    }
  }
  const [first] = files
  if (evenPages(first!)) return
  const settings = partRoot(first!, 'settings') ?? first!.root(first!.addPart('settings', element('w:settings', { 'xmlns:w': WORD })))
  const kept = settings.children.filter((node) => !isElement(node) || node.name !== 'w:evenAndOddHeaders')
  const place = kept.findLastIndex((node) => isElement(node) && BEFORE_EVEN.has(node.name)) + 1
  settings.children = kept.toSpliced(place, 0, element('w:evenAndOddHeaders'))
}

/** Ends the last section of a document, so the next one can have its own page size and headers. */
function closeSection(body: XmlElement): void {
  const section = childOf(body, 'w:sectPr') ?? element('w:sectPr', {}, [element('w:pgSz', { 'w:w': '12240', 'w:h': '15840' })])
  body.children = body.children.filter((node) => node !== section)
  const last = elementsOf(body).at(-1)
  let properties = last && childOf(last, 'w:pPr')
  if (last?.name !== 'w:p' || (properties && childOf(properties, 'w:sectPr'))) {
    body.children.push(thinParagraph(section))
    return
  }
  if (!properties) {
    properties = element('w:pPr')
    last.children.unshift(properties)
  }
  putProperty(properties, section)
}

/** Adds one document to the end of another. */
class Appender {
  readonly #target: WordFile
  readonly #source: WordFile
  readonly #fixTheme: (root: XmlElement) => void
  /** Number that keeps the names of each document apart. */
  readonly #mark: number = 2
  readonly #styles: Styles
  readonly #offsets: Record<NoteKind | 'list' | 'bullet' | 'bookmark', number>
  readonly #bookmarks: Map<string, string>
  readonly #trees: XmlElement[]
  readonly #copied = new Set<string>()
  #drawings = 0

  constructor(target: WordFile, source: WordFile) {
    this.#target = target
    this.#source = source
    this.#fixTheme = themeFixer(target, source)
    const styles = partRoot(target, 'styles') ?? target.root(target.addPart('styles', element('w:styles', { 'xmlns:w': WORD })))
    const taken = [...target.paths, ...elementsOf(styles).map(({ attributes }) => attributes['w:styleId'] ?? '')]
    while (taken.some((name) => name.startsWith(this.#folder) || name.endsWith(`_${this.#mark}`))) this.#mark++

    this.#trees = [source.main, ...source.relations(source.main).filter(({ kind }) => STYLED.has(kind)).map(({ target: path }) => path)].map((path) => source.root(path))
    const sourceStyles = partRoot(source, 'styles') ?? element('w:styles', { 'xmlns:w': WORD })
    for (const root of [...this.#trees, sourceStyles]) this.#fixTheme(root)
    this.#styles = pickStyles(styles, sourceStyles, this.#trees, this.#mark)

    const notes = (kind: NoteKind) => nextId(elementsOf(partRoot(target, kind) ?? element('')), 'w:id')
    const lists = elementsOf(partRoot(target, 'numbering') ?? element(''))
    const marks = find(bodyOf(target), 'w:bookmarkStart')
    this.#offsets = {
      footnotes: notes('footnotes'),
      endnotes: notes('endnotes'),
      comments: notes('comments'),
      list: Math.max(nextId(lists, 'w:numId'), nextId(lists, 'w:abstractNumId')),
      bullet: nextId(lists, 'w:numPicBulletId'),
      bookmark: nextId(marks, 'w:id'),
    }
    const names = new Set(marks.map(({ attributes }) => attributes['w:name']))
    const repeated = find(bodyOf(source), 'w:bookmarkStart').flatMap(({ attributes }) => attributes['w:name'] ?? []).filter((name) => names.has(name))
    const ending = `_${this.#mark}`
    this.#bookmarks = new Map(repeated.map((name) => [name, name.slice(0, NAME_LIMIT - ending.length) + ending]))
  }

  append(): void {
    this.#addLists()
    this.#addStyles()
    NOTE_KINDS.forEach((kind) => this.#addNotes(kind))
    this.#addFonts()
    this.#addBody()
  }

  get #folder(): string {
    return `part${this.#mark}/`
  }

  #addStyles(): void {
    const { added } = this.#styles
    for (const style of added) this.#adapt(style)
    adopt(partRoot(this.#target, 'styles')!, partRoot(this.#source, 'styles') ?? element(''), added)
  }

  #addLists(): void {
    const path = this.#source.part('numbering')
    const used = [...this.#trees, ...this.#styles.added].some((root) => find(root, 'w:numId').some((node) => numberOf(node, 'w:val') > 0))
    if (path === undefined || !used) return
    const source = this.#source.root(path)
    const nodes = elementsOf(source).filter(({ name }) => NUMBERING_ORDER.includes(name))
    nodes.forEach((node, index) => {
      const { attributes } = node
      for (const key of ['w:numId', 'w:abstractNumId']) if (attributes[key]) attributes[key] = String(Number(attributes[key]) + this.#offsets.list)
      if (attributes['w:numPicBulletId']) attributes['w:numPicBulletId'] = String(Number(attributes['w:numPicBulletId']) + this.#offsets.bullet)
      // Word takes two lists with the same code for one, and keeps counting.
      const code = childOf(node, 'w:nsid')
      if (code) code.attributes['w:val'] = (this.#mark * 0x10000 + index).toString(16).toUpperCase().padStart(8, '0')
    })
    this.#addNodes('numbering', nodes)
    const lists = partRoot(this.#target, 'numbering')!
    const place = ({ name }: XmlElement): number => NUMBERING_ORDER.indexOf(name) + 1 || NUMBERING_ORDER.length + 1
    lists.children = elementsOf(lists).toSorted((one, other) => place(one) - place(other))
  }

  #addNotes(kind: NoteKind): void {
    const root = partRoot(this.#source, kind)
    // The ones with a type are the lines that separate the notes from the text.
    const notes = elementsOf(root ?? element('')).filter(({ attributes }) => (attributes['w:type'] ?? 'normal') === 'normal')
    if (!root || !notes.length) return
    for (const note of notes) this.#move(note, 'w:id', this.#offsets[kind])
    this.#addNodes(kind, notes, elementsOf(root).filter((node) => !notes.includes(node)))
  }

  #addFonts(): void {
    const names = new Set(elementsOf(partRoot(this.#target, 'fontTable') ?? element('')).map(({ attributes }) => attributes['w:name']))
    const fonts = elementsOf(partRoot(this.#source, 'fontTable') ?? element('')).filter(({ attributes }) => !names.has(attributes['w:name']))
    if (fonts.length) this.#addNodes('fontTable', fonts)
  }

  /** Adds nodes to the same part of the other file, which starts with the given ones if it is new. */
  #addNodes(kind: string, nodes: XmlElement[], start: XmlElement[] = []): void {
    const from = this.#source.part(kind)!
    const root = this.#source.root(from)
    const to = this.#target.part(kind) ?? this.#target.addPart(kind, element(root.name, { ...root.attributes }, start))
    for (const node of nodes) this.#adapt(node, from, to)
    adopt(this.#target.root(to), root, nodes)
  }

  #addBody(): void {
    const body = bodyOf(this.#source)
    if (!childOf(body, 'w:sectPr')) body.children.push(element('w:sectPr'))
    this.#adapt(body, this.#source.main, this.#target.main)

    const target = bodyOf(this.#target)
    const [first] = find(body, 'w:sectPr')
    const type = childOf(first, 'w:type')
    if (type && ['continuous', 'nextColumn'].includes(type.attributes['w:val'] ?? '')) type.attributes['w:val'] = 'nextPage'
    this.#stopHeaders(target, first!)
    closeSection(target)

    adopt(this.#target.root(this.#target.main), this.#source.root(this.#source.main), body.children, target)
  }

  /** A section without a header repeats the one before, which belongs to another document here. */
  #stopHeaders(target: XmlElement, section: XmlElement): void {
    for (const [kind, reference, root] of BANDS) {
      const typesIn = (node: XmlElement) => new Set(find(node, reference).map(({ attributes }) => attributes['w:type']))
      const missing = [...typesIn(target).difference(typesIn(section))]
      if (!missing.length) continue
      const path = `${this.#folder}${kind}.xml`
      const id = `part${this.#mark}_${kind}`
      this.#target.add(path, element(root, { 'xmlns:w': WORD }, [thinParagraph()]), `application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}+xml`)
      this.#target.relate(this.#target.main, { id, type: `http://schemas.openxmlformats.org/officeDocument/2006/relationships/${kind}`, target: path, external: false })
      section.children.unshift(...missing.map((type) => element(reference, { 'w:type': type!, 'r:id': id })))
      this.#target.root(this.#target.main).attributes['xmlns:r'] ??= 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    }
  }

  /** Changes every number and name that could mean something else in the other file. */
  #adapt(root: XmlElement, from?: string, to?: string): void {
    const relations = new Map(from === undefined ? [] : this.#source.relations(from).map((relation) => [relation.id, relation]))
    walk(root, (node) => {
      renameStyles(node, this.#styles)
      this.#renumber(node)
      // Data tied to a field belongs to the other file, whose title would appear here.
      node.children = node.children.filter((child) => !isElement(child) || !child.name.endsWith(':dataBinding'))
      if (from === undefined || to === undefined) return
      for (const [key, value] of Object.entries(node.attributes)) {
        const relation = key.startsWith('r:') || key === 'o:relid' ? relations.get(value) : undefined
        if (!relation) continue
        const id = `part${this.#mark}_${relation.id}`
        node.attributes[key] = id
        if (this.#copied.has(`${to} ${id}`)) continue
        this.#copied.add(`${to} ${id}`)
        this.#target.relate(to, { ...relation, id, target: relation.external ? relation.target : this.#copy(relation.target) })
      }
    })
  }

  #renumber(node: XmlElement): void {
    const { name, attributes } = node
    const kind = NOTE_KINDS.find((key) => NOTES[key].includes(name))
    if (kind) this.#move(node, 'w:id', this.#offsets[kind])
    delete attributes['w14:paraId']
    delete attributes['w14:textId']
    switch (name) {
      case 'w:numId':
        // Zero means that there is no list.
        if (numberOf(node, 'w:val') > 0) this.#move(node, 'w:val', this.#offsets.list)
        break
      case 'w:abstractNumId':
        this.#move(node, 'w:val', this.#offsets.list)
        break
      case 'w:lvlPicBulletId':
        this.#move(node, 'w:val', this.#offsets.bullet)
        break
      case 'w:bookmarkStart':
      case 'w:bookmarkEnd':
        this.#move(node, 'w:id', this.#offsets.bookmark)
        if (attributes['w:name']) attributes['w:name'] = this.#bookmarks.get(attributes['w:name']) ?? attributes['w:name']
        break
      case 'wp:docPr':
        // Word gives them random numbers, close to the highest one that it accepts.
        attributes.id = String(this.#mark * DRAWINGS + this.#drawings++)
        break
      case 'w:hyperlink':
        if (attributes['w:anchor']) attributes['w:anchor'] = this.#bookmarks.get(attributes['w:anchor']) ?? attributes['w:anchor']
        break
      case 'w:fldSimple':
        if (attributes['w:instr']) attributes['w:instr'] = this.#renameIn(attributes['w:instr'])
        break
      case 'w:instrText':
        node.children = node.children.map((child) => (isElement(child) ? child : this.#renameIn(child)))
    }
  }

  /** Fields such as the ones of an index name the place they point to. */
  readonly #renameIn = (field: string): string =>
    this.#bookmarks.size ? field.replace(/\w+/g, (word) => this.#bookmarks.get(word) ?? word) : field

  readonly #move = ({ attributes }: XmlElement, key: string, offset: number): void => {
    if (attributes[key] !== undefined) attributes[key] = String(Number(attributes[key]) + offset)
  }

  /** Copies a part and the ones it needs to a folder of its own, so no name is repeated. */
  #copy(path: string): string {
    const moved = this.#folder + path
    if (this.#copied.has(path)) return moved
    this.#copied.add(path)
    const type = this.#source.contentType(path) ?? 'application/octet-stream'
    const data = this.#source.data(path)
    if (!data) return moved
    if (/^application\/.*\+xml$/.test(type)) {
      const root = this.#source.root(path)
      this.#fixTheme(root)
      this.#adapt(root)
      this.#target.add(moved, root, type)
    } else this.#target.add(moved, data, type)
    for (const relation of this.#source.relations(path)) this.#target.relate(moved, { ...relation, target: relation.external ? relation.target : this.#copy(relation.target) })
    return moved
  }
}

/** Joins Word files. Each one keeps its styles, headers, lists and notes. */
export function joinDocx(files: WordFile[]): Uint8Array<ArrayBuffer> {
  matchEvenPages(files)
  const [target, ...sources] = files
  for (const source of sources) new Appender(target!, source).append()
  return target!.save()
}
