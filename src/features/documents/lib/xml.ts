export interface XmlElement {
  name: string
  /** Values as they are written in the file, without decoding. */
  attributes: Record<string, string>
  children: XmlNode[]
}
/** Text, comments and instructions stay as they are, so what is not changed is saved exactly the same. */
export type XmlNode = XmlElement | string

const SPECIAL = [['<!--', '-->'], ['<![CDATA[', ']]>'], ['<?', '?>'], ['<!', '>']] as const

export const element = (name: string, attributes: Record<string, string> = {}, children: XmlNode[] = []): XmlElement => ({ name, attributes, children })
export const isElement = (node: XmlNode): node is XmlElement => typeof node !== 'string'
export const elementsOf = ({ children }: XmlElement): XmlElement[] => children.filter(isElement)
export const childOf = (parent: XmlElement | undefined, name: string): XmlElement | undefined => parent?.children.find((node): node is XmlElement => isElement(node) && node.name === name)

function endOf(source: string, closing: string, from: number): number {
  const end = source.indexOf(closing, from)
  if (end === -1) throw new Error(`XML: "${closing}" is missing`)
  return end + closing.length
}

/** A ">" inside quotes does not end a tag. */
function endOfTag(source: string, from: number): number {
  let end = endOf(source, '>', from)
  while ((source.slice(from, end).split('"').length - 1) % 2) end = endOf(source, '>', end)
  return end
}

function readTag(tag: string): XmlElement {
  const name = /^[^\s/>]+/.exec(tag)![0]
  const attributes: Record<string, string> = {}
  let at = name.length
  for (let equals = tag.indexOf('=', at); equals !== -1; equals = tag.indexOf('=', at)) {
    const key = tag.slice(at, equals).trim()
    const quote = tag.slice(equals + 1).trimStart()[0] ?? ''
    const start = tag.indexOf(quote, equals) + 1
    at = endOf(tag, quote, start)
    attributes[key] = tag.slice(start, at - 1).replaceAll('"', '&quot;')
  }
  return element(name, attributes)
}

/** Reads what starts with "<" at a place, and returns where it ends. */
function readMarkup(source: string, start: number, open: XmlElement[]): number {
  const parent = open.at(-1)!
  const special = SPECIAL.find(([opening]) => source.startsWith(opening, start))
  if (special) {
    const end = endOf(source, special[1], start)
    parent.children.push(source.slice(start, end))
    return end
  }
  const end = endOfTag(source, start)
  if (source[start + 1] === '/') {
    open.pop()
    if (!open.length) throw new Error('XML: a tag closes twice')
    return end
  }
  const child = readTag(source.slice(start + 1, end - 1))
  parent.children.push(child)
  if (source[end - 2] !== '/') open.push(child)
  return end
}

/** Reads a file into an element without name, which holds everything. */
export function parseXml(source: string): XmlElement {
  const open = [element('')]
  let at = 0
  while (at < source.length) {
    const next = source.indexOf('<', at)
    const start = next === -1 ? source.length : next
    if (start > at) open.at(-1)!.children.push(source.slice(at, start))
    at = next === -1 ? start : readMarkup(source, start, open)
  }
  if (open.length > 1) throw new Error(`XML: "${open.at(-1)!.name}" is not closed`)
  return open[0]!
}

export function writeXml(node: XmlNode): string {
  if (!isElement(node)) return node
  const { name, attributes, children } = node
  const content = children.map(writeXml).join('')
  if (!name) return content
  const tag = Object.entries(attributes).reduce((text, [key, value]) => `${text} ${key}="${value}"`, name)
  return content ? `<${tag}>${content}</${name}>` : `<${tag}/>`
}

/** Visits an element and everything inside it. */
export function walk(node: XmlElement, visit: (node: XmlElement) => void): void {
  visit(node)
  for (const child of node.children) if (isElement(child)) walk(child, visit)
}
