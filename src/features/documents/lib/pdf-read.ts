import * as pdfjs from 'pdfjs-dist'
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import type { TextItem } from 'pdfjs-dist/types/src/display/api'
import { AppError } from '../../../lib/errors.ts'
import { fontNameOf, readDrawing, type DrawnPicture } from './drawing.ts'
import { findFigures, holds } from './figures.ts'
import { contains, type Box, type PageContent, type Picture, type TextPiece } from './page.ts'

const PHOTO_SCALE = 2
/** A page with less text than this is a scan or a drawing. */
const MIN_TEXT = 12
const MONOSPACE = 'Courier New'
/** Width of its letters compared with the size of the text. */
const MONOSPACE_WIDTH = 0.6

type Canvas = OffscreenCanvasRenderingContext2D

/** pdf.js creates its canvases through this class, because workers have no page. */
class WorkerCanvasFactory {
  create(width: number, height: number) {
    const canvas = new OffscreenCanvas(width, height)
    return { canvas, context: canvas.getContext('2d') }
  }

  reset({ canvas }: { canvas: OffscreenCanvas }, width: number, height: number): void {
    canvas.width = width
    canvas.height = height
  }

  destroy({ canvas }: { canvas: OffscreenCanvas }): void {
    canvas.width = 0
    canvas.height = 0
  }
}

const NO_FILTER = () => 'none'

/** Filters are SVG elements of a page, so a worker paints without them. */
class WorkerFilterFactory {
  addFilter = NO_FILTER
  addHCMFilter = NO_FILTER
  addAlphaFilter = NO_FILTER
  addLuminosityFilter = NO_FILTER
  addKnockoutFilter = NO_FILTER
  addHighlightHCMFilter = NO_FILTER
  destroy(): void {
    // Nothing was created.
  }
}

export async function openPdf(data: Uint8Array, engineUrl: (name: string) => string): Promise<{ pdf: PDFDocumentProxy; close: () => void }> {
  // The library only starts its own worker from a page.
  const port = new Worker(engineUrl('pdf/worker.mjs'), { type: 'module' })
  try {
    const pdf = await pdfjs.getDocument({
      data,
      worker: pdfjs.PDFWorker.create({ port }),
      // The names of the fonts are only sent when this is set.
      fontExtraProperties: true,
      disableFontFace: true,
      cMapUrl: engineUrl('pdf/cmaps/'),
      standardFontDataUrl: engineUrl('pdf/fonts/'),
      wasmUrl: engineUrl('pdf/wasm/'),
      iccUrl: engineUrl('pdf/iccs/'),
      CanvasFactory: WorkerCanvasFactory,
      FilterFactory: WorkerFilterFactory,
      useWorkerFetch: true,
      verbosity: pdfjs.VerbosityLevel.ERRORS,
    }).promise
    return { pdf, close: () => port.terminate() }
  } catch (error) {
    throw new AppError('unreadable', { cause: error })
  }
}

async function toFile(context: Canvas, opaque: boolean): Promise<Pick<Picture, 'data' | 'type'>> {
  const blob = await context.canvas.convertToBlob(opaque ? { type: 'image/jpeg', quality: 0.9 } : { type: 'image/png' })
  return { data: new Uint8Array(await blob.arrayBuffer()), type: opaque ? 'jpg' : 'png' }
}

function isOpaque(context: Canvas): boolean {
  const { width, height } = context.canvas
  const { data } = context.getImageData(0, 0, width, height)
  for (let index = 3; index < data.length; index += 4) if (data[index]! < 255) return false
  return true
}

/** Draws a picture as it is seen on the page, which may turn or mirror it. */
async function exportPicture({ box, bitmap, transform: [a, b, c, d, e, f] }: DrawnPicture): Promise<Picture> {
  const scale = Math.min(4, Math.max(1, bitmap.width / Math.hypot(a, b), bitmap.height / Math.hypot(c, d)))
  const context = new OffscreenCanvas(Math.max(1, Math.round(box.width * scale)), Math.max(1, Math.round(box.height * scale))).getContext('2d')!
  context.scale(scale, scale)
  context.translate(-box.x, -box.y)
  context.transform(a, b, c, d, e, f)
  // A PDF paints pictures upwards in a square whose side is 1.
  context.transform(1 / bitmap.width, 0, 0, -1 / bitmap.height, 0, 1)
  context.drawImage(bitmap, 0, 0)
  return { ...box, ...(await toFile(context, isOpaque(context))) }
}

/** Paints an area of the page as one picture. */
async function photograph(page: PDFPageProxy, area: Box): Promise<Picture> {
  const viewport = page.getViewport({ scale: PHOTO_SCALE, offsetX: -area.x * PHOTO_SCALE, offsetY: -area.y * PHOTO_SCALE })
  const context = new OffscreenCanvas(Math.round(area.width * PHOTO_SCALE), Math.round(area.height * PHOTO_SCALE)).getContext('2d', { alpha: false })!
  await page.render({ canvas: null, canvasContext: context as unknown as CanvasRenderingContext2D, viewport, background: '#fff' }).promise
  return { ...area, ...(await toFile(context, true)) }
}

async function linksOf(page: PDFPageProxy, toPage: (box: number[]) => Box): Promise<{ box: Box; url: string }[]> {
  const annotations = (await page.getAnnotations()) as { subtype?: string; url?: string; rect: number[] }[]
  return annotations.flatMap(({ subtype, url, rect }) => (subtype === 'Link' && url ? [{ box: toPage(rect), url }] : []))
}

/** Reads the text, the lines and the pictures of a page. */
export async function readPage(page: PDFPageProxy): Promise<PageContent> {
  const viewport = page.getViewport({ scale: 1 })
  const { width, height } = viewport
  const toPage = ([x1, y1, x2, y2]: number[]): Box => {
    const [a, b] = viewport.convertToViewportPoint(x1!, y1!) as [number, number]
    const [c, d] = viewport.convertToViewportPoint(x2!, y2!) as [number, number]
    return { x: Math.min(a, c), y: Math.min(b, d), width: Math.abs(a - c), height: Math.abs(b - d) }
  }
  const [operators, { items }, links] = await Promise.all([page.getOperatorList(), page.getTextContent(), linksOf(page, toPage)])
  const drawing = await readDrawing(page, operators, viewport.transform as number[])

  const texts = (items as TextItem[]).flatMap((item): TextPiece[] => {
    if (!item.str.trim() || !item.width) return []
    const [a, b, c, d, e, f] = pdfjs.Util.transform(viewport.transform, item.transform) as [number, number, number, number, number, number]
    // Turned text, such as a stamp on the side, has no place in a paragraph.
    if (Math.abs(b) > Math.abs(a)) return []
    const size = Math.round(Math.hypot(c, d) * 2) / 2
    const font = fontNameOf(page, item.fontName)
    const link = links.find(({ box }) => contains(box, e + item.width / 2, f - size * 0.3))
    // The usual fonts of this kind are wider than those of a PDF.
    const fitted = font.font === MONOSPACE ? Math.min(size, item.width / item.str.length / MONOSPACE_WIDTH) : size
    return [{ ...font, text: item.str, size: fitted, x: e, y: f, width: item.width, color: drawing.colorAt(e, f), link: link?.url }]
  })

  const length = texts.reduce((sum, { text }) => sum + text.length, 0)
  if (length < MIN_TEXT && (drawing.pictures.length || drawing.shapes.length)) {
    return { width, height, texts: [], lines: [], fills: [], pictures: [await photograph(page, { x: 0, y: 0, width, height })] }
  }
  const figures = findFigures(drawing.shapes, texts, { width, height })
  const isLoose = (box: Box) => !figures.some((figure) => contains(figure, box.x + box.width / 2, box.y + box.height / 2))
  // Under recognised text there is a scan of the same text, which would show twice.
  const visible = drawing.pictures.filter(({ box }) => isLoose(box) && (!drawing.hiddenText || box.width * box.height < width * height * 0.8))
  const pictures = await Promise.all([...visible.map(exportPicture), ...figures.map((figure) => photograph(page, figure))])
  drawing.pictures.forEach(({ bitmap }) => bitmap.close())
  return {
    width,
    height,
    texts: texts.filter((text) => !figures.some((figure) => holds(figure, text))),
    lines: drawing.lines.filter(isLoose),
    fills: drawing.fills.filter(isLoose),
    pictures,
  }
}
