import type { WordFile } from './docx-file.ts'
import { childOf, elementsOf, walk, writeXml, type XmlElement } from './xml.ts'

const COLOR_ATTRIBUTES = ['w:themeColor', 'w:themeTint', 'w:themeShade', 'w:themeFill', 'w:themeFillTint', 'w:themeFillShade']
const FONT_ATTRIBUTES = [['w:asciiTheme', 'w:ascii'], ['w:hAnsiTheme', 'w:hAnsi'], ['w:eastAsiaTheme', 'w:eastAsia'], ['w:cstheme', 'w:cs']] as const
/** Drawings can call four of the colours by their use. */
const ALIASES: Record<string, string> = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' }

const themeOf = (file: WordFile): XmlElement | undefined => {
  const path = file.part('theme')
  return path === undefined ? undefined : childOf(file.root(path), 'a:themeElements')
}

/** Font of names such as "minorHAnsi" in texts and "+mn-lt" in drawings. */
function fontOf(theme: XmlElement, name: string): string | undefined {
  const group = childOf(childOf(theme, 'a:fontScheme'), /^(major|\+mj)/.test(name) ? 'a:majorFont' : 'a:minorFont')
  const scripts = [[/EastAsia$|-ea$/, 'a:ea'], [/Bidi$|-cs$/, 'a:cs']] as const
  const script = scripts.find(([ending]) => ending.test(name))?.[1] ?? 'a:latin'
  return childOf(group, script)?.attributes.typeface || undefined
}

function colorOf(theme: XmlElement, name = ''): string | undefined {
  const color = childOf(childOf(theme, 'a:clrScheme'), `a:${ALIASES[name] ?? name}`)
  const [value] = color ? elementsOf(color) : []
  return value?.attributes.lastClr ?? value?.attributes.val
}

function fix(theme: XmlElement, node: XmlElement): void {
  const { name, attributes } = node
  if (name === 'w:rFonts') {
    for (const [key, plain] of FONT_ATTRIBUTES) {
      const font = attributes[key] && fontOf(theme, attributes[key])
      if (font) attributes[plain] = font
      delete attributes[key]
    }
  }
  // Word also writes the final colour next to its name.
  if (name.startsWith('w:')) for (const key of COLOR_ATTRIBUTES) delete attributes[key]
  if (attributes.typeface?.startsWith('+')) attributes.typeface = fontOf(theme, attributes.typeface) ?? attributes.typeface
  const color = name === 'a:schemeClr' ? colorOf(theme, attributes.val) : undefined
  if (color) {
    node.name = 'a:srgbClr'
    node.attributes = { val: color }
  }
}

/** A file has one theme, so the fonts and colours that come from another one are written by their real name. */
export function themeFixer(target: WordFile, source: WordFile): (root: XmlElement) => void {
  const theme = themeOf(source)
  const current = themeOf(target)
  if (!theme || (current && writeXml(current) === writeXml(theme))) return () => {}
  return (root) => walk(root, (node) => fix(theme, node))
}
