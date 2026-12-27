import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { childOf, element, elementsOf, parseXml, writeXml, type XmlElement } from './xml.ts'

const TYPES = '[Content_Types].xml'
const HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const RELATIONSHIPS = 'http://schemas.openxmlformats.org/package/2006/relationships'
const RELATION_TYPE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
export const WORD = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'

/** Link from one part of the file to another one, or to an address. */
export interface Relation {
  id: string
  /** Last word of the type, such as "image". */
  kind: string
  type: string
  target: string
  external: boolean
}

const relationsPath = (path: string): string => {
  const name = path.lastIndexOf('/') + 1
  return `${path.slice(0, name)}_rels/${path.slice(name)}.rels`
}

/** Turns a relative path into one from the root of the file. */
const resolve = (target: string, from: string): string => decodeURI(new URL(target, `file:///${encodeURI(from)}`).pathname.slice(1))

/** The parts inside a DOCX file. They are read when they are needed. */
export class WordFile {
  readonly main: string
  readonly #files: Map<string, Uint8Array>
  readonly #trees = new Map<string, XmlElement>()

  constructor(data: Uint8Array) {
    this.#files = new Map(Object.entries(unzipSync(data)))
    this.main = this.relations('').find(({ kind }) => kind === 'officeDocument')!.target
  }

  get paths(): string[] {
    return [...this.#files.keys(), ...this.#trees.keys()]
  }

  data(path: string): Uint8Array | undefined {
    return this.#files.get(path)
  }

  /** Main element of a part. Changes in it are saved. */
  root(path: string): XmlElement {
    let tree = this.#trees.get(path)
    if (!tree) {
      const data = this.#files.get(path)
      if (!data) throw new Error(`DOCX: "${path}" is missing`)
      tree = parseXml(strFromU8(data).replace(/^\ufeff/, ''))
      this.#trees.set(path, tree)
    }
    return elementsOf(tree)[0]!
  }

  relations(path: string): Relation[] {
    const relations = relationsPath(path)
    if (!this.#files.has(relations) && !this.#trees.has(relations)) return []
    return elementsOf(this.root(relations)).map(({ attributes: { Id = '', Type = '', Target = '', TargetMode } }) => {
      const external = TargetMode === 'External'
      return { id: Id, type: Type, kind: Type.slice(Type.lastIndexOf('/') + 1), external, target: external ? Target : resolve(Target, path) }
    })
  }

  /** Part of a kind that belongs to the document, such as "styles". */
  part(kind: string): string | undefined {
    return this.relations(this.main).find((relation) => relation.kind === kind)?.target
  }

  relate(path: string, { id, type, target, external }: Omit<Relation, 'kind'>): void {
    const relations = relationsPath(path)
    if (!this.#files.has(relations) && !this.#trees.has(relations)) this.#trees.set(relations, element('', {}, [HEADER, element('Relationships', { xmlns: RELATIONSHIPS })]))
    this.root(relations).children.push(element('Relationship', { Id: id, Type: type, Target: external ? target : `/${encodeURI(target)}`, ...(external && { TargetMode: 'External' }) }))
  }

  contentType(path: string): string | undefined {
    const types = elementsOf(this.root(TYPES))
    const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase()
    const found = types.find(({ attributes }) => attributes.PartName === `/${path}`) ?? types.find(({ attributes }) => attributes.Extension?.toLowerCase() === extension)
    return found?.attributes.ContentType
  }

  /** Adds a part, as bytes or as its main element. */
  add(path: string, content: Uint8Array | XmlElement, contentType: string): void {
    if (content instanceof Uint8Array) this.#files.set(path, content)
    else this.#trees.set(path, element('', {}, [HEADER, content]))
    this.root(TYPES).children.push(element('Override', { PartName: `/${encodeURI(path)}`, ContentType: contentType }))
  }

  /** Adds a part that belongs to the document, such as its notes. */
  addPart(kind: string, root: XmlElement): string {
    const path = resolve(`${kind}.xml`, this.main)
    this.add(path, root, `application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}+xml`)
    this.relate(this.main, { id: `${kind}Part`, type: `${RELATION_TYPE}/${kind}`, target: path, external: false })
    return path
  }

  save(): Uint8Array<ArrayBuffer> {
    const trees = [...this.#trees].map(([path, tree]) => [path, strToU8(writeXml(tree))] as const)
    return zipSync(Object.fromEntries([...this.#files, ...trees]))
  }
}

/** Opens a DOCX file. Nothing comes back when it is written in one of the unusual ways that the format allows. */
export function openDocx(data: Uint8Array): WordFile | undefined {
  try {
    const file = new WordFile(data)
    const root = file.root(file.main)
    return root.name === 'w:document' && root.attributes['xmlns:w'] === WORD && childOf(root, 'w:body') ? file : undefined
  } catch {
    return undefined
  }
}
