import type { PDFDocumentProxy } from 'pdfjs-dist'
import { engineUrl } from '../../../lib/engines.ts'
import { openPdf } from './pdf-read.ts'
import type { PageSize } from './tasks.ts'

/** Files kept open. More of them could fill the memory of a phone. */
const LIMIT = 3
/** Phones refuse canvases that are much larger. */
const MAX_PIXELS = 12_000_000

type Opened = Awaited<ReturnType<typeof openPdf>>
const opened = new Map<string, Opened>()

/** Opens a file, or finds it among the last ones. */
async function pdfOf(key: string, file: Blob): Promise<PDFDocumentProxy> {
  const found = opened.get(key) ?? (await openPdf(new Uint8Array(await file.arrayBuffer()), engineUrl))
  opened.delete(key)
  opened.set(key, found)
  const [oldest] = opened.keys()
  if (opened.size > LIMIT) {
    opened.get(oldest!)!.close()
    opened.delete(oldest!)
  }
  return found.pdf
}

export async function pageSizes(key: string, file: Blob): Promise<PageSize[]> {
  const pdf = await pdfOf(key, file)
  const sizes: PageSize[] = []
  for (let number = 1; number <= pdf.numPages; number++) {
    const { width, height } = (await pdf.getPage(number)).getViewport({ scale: 1 })
    sizes.push({ width, height })
  }
  return sizes
}

/** Paints a page with that many pixels of width. */
export async function paintPage(key: string, file: Blob, number: number, width: number): Promise<ImageBitmap> {
  const page = await (await pdfOf(key, file)).getPage(number)
  const size = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: Math.min(width / size.width, Math.sqrt(MAX_PIXELS / (size.width * size.height))) })
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)))
  const canvasContext = canvas.getContext('2d', { alpha: false }) as unknown as CanvasRenderingContext2D
  await page.render({ canvas: null, canvasContext, viewport, background: '#fff' }).promise
  page.cleanup()
  return canvas.transferToImageBitmap()
}
