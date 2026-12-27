import { engineUrl } from '../../../lib/engines.ts'
import type { TextStyle } from './page.ts'

type Face = Pick<TextStyle, 'font' | 'bold' | 'italic'>
type Generic = 'serif' | 'sans-serif' | 'monospace'

/** Fonts of Word and the free ones whose letters have the same widths. */
const TWINS: Record<string, string> = {
  Arial: 'LiberationSans',
  'Times New Roman': 'LiberationSerif',
  'Courier New': 'LiberationMono',
  Calibri: 'Carlito',
  Cambria: 'Caladea',
}
const GENERIC: Record<Generic, string> = { serif: 'Times New Roman', 'sans-serif': 'Arial', monospace: 'Courier New' }

const known = new Map<string, Promise<boolean>>()
const nameOf = ({ font, bold, italic }: Face): string => `word ${font}${bold ? ' Bold' : ''}${italic ? ' Italic' : ''}`

async function load(face: Face): Promise<boolean> {
  const { font, bold, italic } = face
  const style = `${bold ? 'Bold' : ''}${italic ? 'Italic' : ''}` || 'Regular'
  const twin = TWINS[font]
  const file = engineUrl(`fonts/${twin}-${style}.ttf`)
  const local = `${font}${bold ? ' Bold' : ''}${italic ? ' Italic' : ''}`.replaceAll('"', '')
  const source = twin ? `url(${file})` : `local("${local}")`
  try {
    const loaded = await new FontFace(nameOf(face), source).load()
    // Workers keep their fonts here, and pages in "document".
    ;(self as unknown as { fonts: FontFaceSet }).fonts.add(loaded)
    return true
  } catch {
    return false
  }
}

function isUsable(face: Face): Promise<boolean> {
  const name = nameOf(face)
  const found = known.get(name) ?? load(face)
  known.set(name, found)
  return found
}

/** Gets a font ready to be measured. One that this device lacks gives way to the closest of Word. */
export async function chooseFont<T extends Face>(face: T, generic: string): Promise<T> {
  if (await isUsable(face)) return face
  const closest = { ...face, font: GENERIC[generic as Generic] ?? GENERIC['sans-serif'] }
  await isUsable(closest)
  return closest
}

const SCALE = 100
let context: OffscreenCanvasRenderingContext2D | undefined

/** Width that Word gives to a text, in points. */
export function measure(text: string, style: Face & Pick<TextStyle, 'size'>): number {
  context ??= new OffscreenCanvas(1, 1).getContext('2d')!
  context.font = `${SCALE}px "${nameOf(style)}"`
  // Word neither joins letters nor moves pairs of them closer.
  context.fontKerning = 'none'
  context.textRendering = 'optimizeSpeed'
  return (context.measureText(text).width * style.size) / SCALE
}
