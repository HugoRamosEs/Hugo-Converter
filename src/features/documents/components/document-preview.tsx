import { ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { ProgressBar } from '@/components/progress-bar'
import { useI18n } from '@/i18n/provider'
import { fill, plural } from '@/i18n/text'
import type { Doc, DocumentStore, Preview } from '../lib/document-store'
import { MAX_ZOOM, MIN_ZOOM, stepZoom, wheelZoom } from '../lib/zoom'

/** Wait before painting, so fast scrolling and zooming do not paint what is left behind. */
const PAUSE = 120
/** Wait before opening the files, so a password is not tried with every letter. */
const TYPING = 400

interface Props {
  store: DocumentStore
  documents: Doc[]
  /** Part of the Word engine that is already here. It is 1 while it opens, and missing once it works. */
  engine?: number
}

/** The documents one after another, as they will be once they are joined. */
export function DocumentPreview({ store, documents, engine }: Readonly<Props>) {
  const { t, locale } = useI18n()
  const text = t.documents.preview
  const { scroller, zoom, setZoom } = useZoom()

  useEffect(() => {
    const timer = setTimeout(() => store.preview(), TYPING)
    return () => clearTimeout(timer)
  }, [store, documents])

  const pages = documents.flatMap(({ preview }) => preview?.pages ?? [])
  const widest = Math.max(...pages.map(({ width }) => width))
  const percent = new Intl.NumberFormat(locale, { style: 'percent' }).format(zoom)
  const complete = documents.every(({ preview }) => preview)
  return (
    <section ref={scroller} aria-label={text.title} className="preview max-lg:order-2">
      <div className="bg-paper border-line sticky top-0 left-0 z-10 flex items-center gap-3 border-b py-1.5 pr-2 pl-4">
        <h2 className="font-bold">{text.title}</h2>
        <p className="text-muted grow truncate text-sm tabular-nums">{complete && plural(t.documents.pages, pages.length)}</p>
        <div className="flex shrink-0 items-center">
          <button type="button" disabled={zoom <= MIN_ZOOM} onClick={() => setZoom((current) => stepZoom(current, -1))} aria-label={text.zoomOut} title={text.zoomOut} className="icon-button press">
            <ZoomOut className="size-5" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setZoom(() => 1)} aria-label={fill(text.fit, { percent })} title={fill(text.fit, { percent })} className="button button-plain press min-w-16 px-1 text-sm tabular-nums">
            {percent}
          </button>
          <button type="button" disabled={zoom >= MAX_ZOOM} onClick={() => setZoom((current) => stepZoom(current, 1))} aria-label={text.zoomIn} title={text.zoomIn} className="icon-button press">
            <ZoomIn className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>
      <ol className="mx-auto flex flex-col gap-4 p-4 sm:p-6" style={{ width: `calc(${zoom} * min(100%, 54rem))` }}>
        {documents.map((doc) => (
          <li key={doc.id}>
            {doc.preview ? <Pages store={store} name={doc.file.name} preview={doc.preview} widest={widest} scroller={scroller} /> : <Missing doc={doc} engine={engine} />}
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Zoom of the preview. The middle of the screen stays where it was. */
function useZoom() {
  const scroller = useRef<HTMLElement>(null)
  const [zoom, setZoom] = useState(1)
  const middle = useRef({ x: 0, y: 0 })

  const change = useCallback((next: (current: number) => number) => {
    const { scrollLeft, scrollTop, scrollWidth, scrollHeight, clientWidth, clientHeight } = scroller.current!
    middle.current = { x: (scrollLeft + clientWidth / 2) / scrollWidth, y: (scrollTop + clientHeight / 2) / scrollHeight }
    setZoom(next)
  }, [])

  useLayoutEffect(() => {
    if (!middle.current.y) return
    const element = scroller.current!
    element.scrollLeft = middle.current.x * element.scrollWidth - element.clientWidth / 2
    element.scrollTop = middle.current.y * element.scrollHeight - element.clientHeight / 2
  }, [zoom])

  // Ctrl and the wheel, which is also what a touchpad sends for a pinch. React cannot stop the zoom of the browser.
  useEffect(() => {
    const element = scroller.current!
    const turn = (event: WheelEvent) => {
      if (!event.ctrlKey) return
      event.preventDefault()
      change((current) => wheelZoom(current, event.deltaY))
    }
    element.addEventListener('wheel', turn, { passive: false })
    return () => element.removeEventListener('wheel', turn)
  }, [change])

  return { scroller, zoom, setZoom: change }
}

interface PagesProps {
  store: DocumentStore
  name: string
  preview: Preview
  /** Width of the widest page of all, which fills the space. */
  widest: number
  scroller: RefObject<HTMLElement | null>
}

function Pages({ store, name, preview, widest, scroller }: Readonly<PagesProps>) {
  const { t } = useI18n()
  return (
    <div className="flex flex-col items-center gap-4">
      {preview.pages.map(({ width, height }, index) => (
        <figure key={`${preview.key}-${index}`} aria-label={fill(t.documents.preview.page, { number: index + 1, name })} className="preview-page appear" style={{ width: `${(width / widest) * 100}%`, aspectRatio: `${width} / ${height}` }}>
          <Page store={store} preview={preview} number={index + 1} scroller={scroller} />
        </figure>
      ))}
    </div>
  )
}

type PageProps = Pick<PagesProps, 'store' | 'preview' | 'scroller'> & { number: number }

/** Painted only while it is near the screen, with the pixels that its size needs. */
function Page({ store, preview, number, scroller }: Readonly<PageProps>) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [near, setNear] = useState(false)

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry!.isIntersecting), { root: scroller.current, rootMargin: '60% 0px' })
    observer.observe(canvas.current!)
    return () => observer.disconnect()
  }, [scroller])

  useEffect(() => {
    if (!near) return
    const element = canvas.current!
    const context = element.getContext('bitmaprenderer')!
    let timer: ReturnType<typeof setTimeout>
    let latest = 0
    const paint = async () => {
      const turn = ++latest
      const width = element.clientWidth * Math.min(devicePixelRatio, 2)
      // A page that cannot be painted stays white.
      const bitmap = await store.page(preview, number, width).catch(() => undefined)
      if (turn === latest && bitmap) context.transferFromImageBitmap(bitmap)
      else bitmap?.close()
    }
    const observer = new ResizeObserver(() => {
      clearTimeout(timer)
      timer = setTimeout(() => void paint(), PAUSE)
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      clearTimeout(timer)
      latest = -1
      context.transferFromImageBitmap(null)
    }
  }, [near, store, preview, number])

  return <canvas ref={canvas} className="block size-full" />
}

/** Stands for a document that is not ready to be seen. */
function Missing({ doc: { file, info, password, error, previewError }, engine }: Readonly<{ doc: Doc; engine?: number }>) {
  const { t } = useI18n()
  const text = t.documents.preview
  const { name } = file
  const failure = previewError ?? error
  const locked = info?.locked && !password
  const loading = !failure && !locked
  const waiting = loading && engine !== undefined
  const downloading = waiting && engine < 1
  const messageOf = (): string => {
    if (failure) return `${name}: ${t.errors[failure]}`
    if (waiting) return downloading ? t.documents.engine : t.documents.opening
    return fill(locked ? text.locked : text.loading, { name })
  }
  return (
    <div className="border-edge text-muted grid min-h-48 place-content-center justify-items-center gap-4 rounded-lg border border-dashed p-6 text-center">
      {loading && !downloading && <span className="spinner" aria-hidden="true" />}
      <p className="font-medium text-pretty wrap-anywhere">{messageOf()}</p>
      {downloading && <ProgressBar value={engine} label={t.files.progress} className="bg-paper h-2 w-48 rounded-full" />}
    </div>
  )
}
