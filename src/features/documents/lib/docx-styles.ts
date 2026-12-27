import { childOf, element, elementsOf, walk, writeXml, type XmlElement } from './xml.ts'

/** Word expects the properties in this order. */
const PARAGRAPH_ORDER = 'pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr sectPr pPrChange'
const TEXT_ORDER = 'rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath'
const ORDER = { 'w:pPr': PARAGRAPH_ORDER.split(' '), 'w:rPr': TEXT_ORDER.split(' ') }
type Properties = keyof typeof ORDER

/** What Word uses when a file says nothing. */
const TIMES = { 'w:ascii': 'Times New Roman', 'w:hAnsi': 'Times New Roman', 'w:eastAsia': 'Times New Roman', 'w:cs': 'Times New Roman' }
const IMPLIED: Record<Properties, XmlElement> = {
  'w:rPr': element('w:rPr', {}, [element('w:rFonts', TIMES), element('w:kern', { 'w:val': '0' }), element('w:sz', { 'w:val': '20' }), element('w:szCs', { 'w:val': '20' })]),
  'w:pPr': element('w:pPr', {}, [element('w:spacing', { 'w:before': '0', 'w:after': '0', 'w:line': '240', 'w:lineRule': 'auto' })]),
}
const THEME_FONTS: Record<string, string> = { 'w:ascii': 'w:asciiTheme', 'w:hAnsi': 'w:hAnsiTheme', 'w:eastAsia': 'w:eastAsiaTheme', 'w:cs': 'w:cstheme' }
const REFERENCES = new Set(['w:pStyle', 'w:rStyle', 'w:tblStyle', 'w:basedOn', 'w:next', 'w:link', 'w:styleLink', 'w:numStyleLink'])

const isOn = (value?: string): boolean => value === '1' || value === 'true' || value === 'on'
const idOf = ({ attributes }: XmlElement): string => attributes['w:styleId'] ?? ''
const stylesIn = (root: XmlElement): XmlElement[] => elementsOf(root).filter(({ name }) => name === 'w:style')
const defaultOf = (styles: XmlElement[], type: string): XmlElement | undefined => styles.find(({ attributes }) => attributes['w:type'] === type && isOn(attributes['w:default']))

/** Adds a property in the place where Word expects it. */
export function putProperty(properties: XmlElement, property: XmlElement): void {
  const order = ORDER[properties.name as Properties]
  const place = (name: string) => (order.indexOf(name.slice(2)) + 1 || order.length + 1)
  const next = properties.children.findIndex((node) => typeof node !== 'string' && place(node.name) > place(property.name))
  properties.children.splice(next === -1 ? properties.children.length : next, 0, property)
}

/** Properties of both, where the second ones win. */
function merge(under: XmlElement, over?: XmlElement): XmlElement {
  const result = element(under.name, {}, [...(over?.children ?? [])])
  for (const property of elementsOf(under)) {
    const own = childOf(result, property.name)
    if (!own) putProperty(result, property)
    else if (property.name === 'w:rFonts' || property.name === 'w:spacing') {
      const inherited = Object.entries(property.attributes).filter(([key]) => !(THEME_FONTS[key] && own.attributes[THEME_FONTS[key]]) && !Object.entries(THEME_FONTS).some(([font, theme]) => theme === key && own.attributes[font]))
      result.children[result.children.indexOf(own)] = element(own.name, { ...Object.fromEntries(inherited), ...own.attributes })
    }
  }
  return result
}

const defaultsOf = (root: XmlElement, name: Properties): XmlElement => merge(IMPLIED[name], childOf(childOf(childOf(root, 'w:docDefaults'), `${name}Default`), name))

/** Default properties of one file that are not the same in the other. */
function differences(root: XmlElement, other: XmlElement, name: Properties): XmlElement {
  const same = new Set(elementsOf(defaultsOf(other, name)).map(writeXml))
  return element(name, {}, elementsOf(defaultsOf(root, name)).filter((property) => !same.has(writeXml(property))))
}

const AFTER_PROPERTIES = new Set(['w:rPr', 'w:tblPr', 'w:trPr', 'w:tcPr', 'w:tblStylePr'])

/** Writes in a style the default properties that its file had. */
function fold(style: XmlElement, defaults: XmlElement[]): void {
  for (const properties of defaults) {
    if (!properties.children.length) continue
    const own = childOf(style, properties.name)
    const merged = merge(properties, own)
    if (own) own.children = merged.children
    else {
      const place = style.children.findIndex((node) => typeof node !== 'string' && AFTER_PROPERTIES.has(node.name))
      style.children.splice(place === -1 ? style.children.length : place, 0, merged)
    }
  }
}

type Attributes = XmlElement['attributes']
const baseOf = (style: XmlElement): string => childOf(style, 'w:basedOn')?.attributes['w:val'] ?? ''
const styleIn = (node: XmlElement, holder: string, name: string): string | undefined => childOf(childOf(node, holder), name)?.attributes['w:val']

/** Default spacing written in a style beats the one of a table, which must win. So paragraphs in tables get theirs back. */
function keepTableSpacing(node: XmlElement, spacingOf: (id: string) => Attributes, usual: { paragraph: string; table: string }, inTable: Attributes = {}): void {
  for (const child of elementsOf(node)) {
    let inside = inTable
    if (child.name === 'w:tbl') inside = spacingOf(styleIn(child, 'w:tblPr', 'w:tblStyle') ?? usual.table)
    if (child.name === 'w:p') {
      if (Object.keys(inTable).length) setSpacing(child, { ...inTable, ...spacingOf(styleIn(child, 'w:pPr', 'w:pStyle') ?? usual.paragraph) })
      inside = {}
    }
    keepTableSpacing(child, spacingOf, usual, inside)
  }
}

function setSpacing(paragraph: XmlElement, spacing: Attributes): void {
  let properties = childOf(paragraph, 'w:pPr')
  if (!properties) {
    properties = element('w:pPr')
    paragraph.children.unshift(properties)
  }
  const own = childOf(properties, 'w:spacing')
  if (own) own.attributes = { ...spacing, ...own.attributes }
  else putProperty(properties, element('w:spacing', spacing))
}

export interface Styles {
  /** Styles that the other file needs. */
  added: XmlElement[]
  /** New id of each style. */
  ids: Map<string, string>
  /** Styles for the paragraphs and tables that name none. */
  paragraph?: string
  table?: string
}

/** Finds which styles in use must be added to another file, with new names so both looks survive. */
export function pickStyles(target: XmlElement, source: XmlElement, trees: XmlElement[], mark: number): Styles {
  const styles = stylesIn(source)
  const current = new Map(stylesIn(target).map((style) => [idOf(style), style]))
  const defaults = [differences(source, target, 'w:pPr'), differences(source, target, 'w:rPr')]
  const ensure = (type: string, name: string): string => {
    let style = defaultOf(styles, type)
    if (!style) {
      style = element('w:style', { 'w:type': type, 'w:default': '1', 'w:styleId': name }, [element('w:name', { 'w:val': name })])
      styles.push(style)
    }
    return idOf(style)
  }
  const paragraph = ensure('paragraph', 'PlainText0')
  const table = ensure('table', 'PlainTable0')
  const byId = new Map(styles.map((style) => [idOf(style), style]))

  const spacingOf = (id: string): Attributes => {
    const style = byId.get(id)
    return style ? { ...spacingOf(baseOf(style)), ...childOf(childOf(style, 'w:pPr'), 'w:spacing')?.attributes } : {}
  }
  if (defaults[0]!.children.length) for (const root of trees) keepTableSpacing(root, spacingOf, { paragraph, table })

  const used = new Set<string>()
  const collect = (root: XmlElement): void =>
    walk(root, ({ name, attributes }) => {
      if (name === 'w:p') used.add(paragraph)
      if (name === 'w:tbl') used.add(table)
      if (REFERENCES.has(name) && name !== 'w:next') used.add(attributes['w:val'] ?? '')
    })
  trees.forEach(collect)
  // Styles depend on others, which join the set while it is read.
  for (const id of used) if (byId.has(id)) collect(byId.get(id)!)
  const needed = [...used].flatMap((id) => byId.get(id) ?? [])

  // A style is shared only when it and everything below it are the same. Lists would keep counting, so they are not shared.
  const sameDefaults = defaults.every(({ children }) => !children.length)
  const isShared = (style: XmlElement): boolean => {
    const text = writeXml(style)
    const base = byId.get(baseOf(style))
    return sameDefaults && !text.includes('<w:numPr') && current.has(idOf(style)) && writeXml(current.get(idOf(style))!) === text && (!base || isShared(base))
  }
  const added = needed.filter((style) => !isShared(style))
  const ids = new Map(added.map((style) => [idOf(style), `${idOf(style)}_${mark}`]))
  for (const style of added) {
    if (style.attributes['w:type'] === 'paragraph' && !childOf(style, 'w:basedOn')) fold(style, defaults)
    style.attributes['w:styleId'] = ids.get(idOf(style))!
    delete style.attributes['w:default']
    const name = childOf(style, 'w:name')
    if (name) name.attributes['w:val'] += ` (${mark})`
    style.children = style.children.filter((node) => typeof node === 'string' || node.name !== 'w:aliases')
  }
  return { added, ids, paragraph: ids.get(paragraph), table: ids.get(table) }
}

/** Uses the new names of the styles. */
export function renameStyles({ name, attributes, children }: XmlElement, { ids, paragraph, table }: Styles): void {
  const id = attributes['w:val']
  if (REFERENCES.has(name) && id !== undefined) attributes['w:val'] = ids.get(id) ?? id
  if (name === 'w:p' && paragraph) nameStyle(children, 'w:pPr', element('w:pStyle', { 'w:val': paragraph }))
  if (name === 'w:tbl' && table) nameStyle(children, 'w:tblPr', element('w:tblStyle', { 'w:val': table }))
}

/** Names a style when there is none. It always goes first. */
function nameStyle(children: XmlElement['children'], holder: string, style: XmlElement): void {
  const properties = children.find((node): node is XmlElement => typeof node !== 'string' && node.name === holder)
  if (!properties) children.unshift(element(holder, {}, [style]))
  else if (!childOf(properties, style.name)) properties.children.unshift(style)
}
