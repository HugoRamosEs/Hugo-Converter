import { setBusy } from '../../../lib/busy.ts'
import type { ErrorCode } from '../../../lib/errors.ts'
import { saveFiles } from '../../../lib/files.ts'
import { Store } from '../../../lib/store.ts'
import { codeOf, isCancelled, WorkerPool } from '../../../lib/worker-pool.ts'
import { actionFor, canProtect, needsEngine, outputName, type Settings } from './plan.ts'
import type { DocumentResult, DocumentTask, Inspected, PageSize, Progress } from './tasks.ts'

/** A document as a PDF that asks for no password, ready to be painted. */
export interface Preview {
  key: string
  file: Blob
  pages: PageSize[]
}

export interface Doc {
  id: string
  file: File
  /** Missing until the file is read. */
  info?: Inspected
  /** Password that opens it, when it has one. */
  password: string
  error?: ErrorCode
  preview?: Preview
  previewError?: ErrorCode
}

export type ReadyDoc = Doc & { info: Inspected }

export interface State {
  documents: Doc[]
  /** Part of the Word engine that is already here. It is 1 while it opens, and missing once it works. */
  engine?: number
  conversion?: { status: 'running' | 'done'; done: number; total: number; current: Progress; failed: number; saved: boolean }
}

export interface Names {
  /** File with every document in one. */
  joined: string
  /** File that holds several documents. */
  zip: string
}

export const EMPTY: State = { documents: [] }

const NOT_STARTED: Progress = { engine: false, value: 0 }
const READERS = 2

const createWorker = () => new Worker(new URL('../worker/document.worker.ts', import.meta.url), { type: 'module' })

export const isReady = (doc: Doc): doc is ReadyDoc => doc.info !== undefined

/** Documents that were added and the work done on them. */
export class DocumentStore extends Store<State> {
  readonly #readers = new WorkerPool<DocumentTask, DocumentResult, Progress>(createWorker, READERS)
  // The Word engine takes a lot of memory, so there is only one.
  readonly #converter = new WorkerPool<DocumentTask, DocumentResult, Progress>(createWorker, 1)
  // Work without that engine does not wait for its download.
  readonly #light = new WorkerPool<DocumentTask, DocumentResult, Progress>(createWorker, 1)
  // The preview has its own worker, which keeps the files open.
  readonly #viewer = new WorkerPool<DocumentTask, DocumentResult, Progress>(createWorker, 1)
  readonly #pdfs = new Map<string, Promise<Blob>>()
  readonly #previewing = new Map<string, Promise<unknown>>()
  #pool = this.#converter
  #results: { name?: string; file: Blob }[] = []
  #prepared = false

  constructor() {
    super(EMPTY)
  }

  async add(files: File[]): Promise<void> {
    const added = files.map((file): Doc => ({ id: crypto.randomUUID(), file, password: '' }))
    this.#forgetResults()
    this.set({ documents: [...this.get().documents, ...added] })
    await Promise.all(
      added.map(async ({ id, file }) => {
        try {
          const info = (await this.#readers.run({ type: 'inspect', file })) as Inspected
          this.#change(id, { info })
          if (info.format !== 'pdf') this.#prepare()
        } catch (error) {
          this.#change(id, { error: codeOf(error) })
        }
      }),
    )
  }

  remove(id: string): void {
    this.#forgetResults()
    this.#forgetPdf(id)
    this.set({ documents: this.get().documents.filter((doc) => doc.id !== id) })
  }

  clear(): void {
    this.#readers.stop()
    this.#viewer.stop()
    this.#pdfs.clear()
    this.#previewing.clear()
    this.#forgetResults()
    this.set({ documents: [] })
  }

  /** Moves a document one place up or down. */
  move(id: string, step: -1 | 1): void {
    const documents = [...this.get().documents]
    const from = documents.findIndex((doc) => doc.id === id)
    const [doc] = documents.splice(from, 1)
    this.#forgetResults()
    this.set({ documents: documents.toSpliced(from + step, 0, doc!) })
  }

  unlock(id: string, password: string): void {
    this.#forgetResults()
    this.#forgetPdf(id)
    this.#change(id, { password, error: undefined, preview: undefined, previewError: undefined })
  }

  /** Gets every document that can be opened ready to be seen. */
  preview(): void {
    for (const doc of this.get().documents.filter(isReady)) {
      const { id, info, password, preview, previewError } = doc
      if (preview || previewError || this.#previewing.has(id) || (info.locked && !password)) continue
      // A cancelled one changes nothing, and the new list makes the screen ask for it again.
      const work = this.#view(doc).catch((error: unknown): Partial<Doc> => (isCancelled(error) ? {} : { previewError: codeOf(error) }))
      this.#previewing.set(id, work)
      void work.then((change) => {
        // The password may have changed in the meantime.
        if (this.#previewing.get(id) !== work) return
        this.#previewing.delete(id)
        this.#change(id, change)
      })
    }
  }

  async page({ key, file }: Preview, number: number, width: number): Promise<ImageBitmap> {
    return (await this.#viewer.run({ type: 'paint', key, file, number, width })) as ImageBitmap
  }

  /** Results are thrown away when anything they depend on changes. */
  settingsChanged(): void {
    this.#forgetResults()
  }

  async convert(settings: Settings, names: Names): Promise<void> {
    const documents = this.get().documents.filter(isReady)
    const files = documents.map(({ info }) => info)
    const join = actionFor(files, settings) === 'join'
    this.#pool = needsEngine(files, settings) ? this.#converter : this.#light
    // The old Word format is written at the end, from the joined document.
    const partFormat = join && settings.output === 'doc' ? 'docx' : settings.output
    const newPassword = settings.protect && canProtect(settings.output) ? settings.password : undefined
    const { engine } = this.get()
    const current = this.#pool === this.#converter && engine !== undefined ? { engine: true, value: engine } : NOT_STARTED
    this.#results = []
    this.set({ conversion: { status: 'running', done: 0, total: documents.length, current, failed: 0, saved: false } })
    setBusy(this, true)
    try {
      const results = await Promise.all(documents.map((doc) => this.#convertOne(doc, partFormat, join ? undefined : newPassword)))
      this.#results = results.filter((file) => file !== undefined)
      if (join) {
        // A joined document with a missing part would be a bad surprise.
        const complete = this.#results.length === documents.length
        this.#results = complete ? [{ file: await this.#run({ type: 'join', files: this.#results.map(({ file }) => file), to: settings.output, newPassword }) }] : []
      }
      this.#report({ status: 'done', saved: this.#results.length > 0 })
      if (this.#results.length) await this.save(names)
    } catch (error) {
      if (isCancelled(error)) return
      this.#results = []
      this.#report({ status: 'done', failed: documents.length })
    } finally {
      setBusy(this, false)
    }
  }

  cancel(): void {
    this.#light.stop()
    this.#converter.stop()
    this.#prepared = false
    this.#forgetResults()
  }

  save({ joined, zip }: Names): Promise<void> {
    return saveFiles(this.#results.map(({ name = joined, file }) => ({ name, file })), zip)
  }

  async #convertOne(doc: ReadyDoc, output: Settings['output'], newPassword?: string) {
    const { id, file, info, password } = doc
    try {
      if (output === 'pdf' && !newPassword) return { name: outputName(file.name, output), file: await this.#pdfOf(doc) }
      const result = await this.#run({ type: 'convert', file, from: info.format, to: output, password: info.locked ? password : undefined, newPassword })
      return { name: outputName(file.name, output), file: result }
    } catch (error) {
      if (isCancelled(error)) throw error
      this.#change(id, { error: codeOf(error) })
      this.#report({ failed: this.get().conversion!.failed + 1 })
    } finally {
      if (this.get().conversion) this.#report({ done: this.get().conversion!.done + 1, current: NOT_STARTED })
    }
  }

  /** The document as a PDF with no password. The preview and the conversion share it. */
  #pdfOf(doc: ReadyDoc): Promise<Blob> {
    const known = this.#pdfs.get(doc.id)
    if (known) return known
    const making = this.#makePdf(doc)
    this.#pdfs.set(doc.id, making)
    making.catch(() => this.#pdfs.get(doc.id) === making && this.#pdfs.delete(doc.id))
    return making
  }

  async #makePdf({ file, info: { format, locked }, password }: ReadyDoc): Promise<Blob> {
    const open = locked ? ((await this.#light.run({ type: 'convert', file, from: format, to: format, password })) as Blob) : file
    if (format === 'pdf') return open
    return (await this.#converter.run({ type: 'convert', file: open, from: format, to: 'pdf' }, (current) => this.#progress(current))) as Blob
  }

  async #view(doc: ReadyDoc): Promise<Partial<Doc>> {
    const file = await this.#pdfOf(doc)
    const key = crypto.randomUUID()
    return { preview: { key, file, pages: (await this.#viewer.run({ type: 'measure', key, file })) as PageSize[] } }
  }

  #forgetPdf(id: string): void {
    this.#pdfs.delete(id)
    this.#previewing.delete(id)
  }

  /** Starts the Word engine as soon as there is a Word file, while the settings are chosen. */
  #prepare(): void {
    if (this.#prepared) return
    this.#prepared = true
    // A failure is told when a file is converted.
    this.#converter.run({ type: 'prepare' }, (current) => this.#progress(current)).catch(() => {
      this.#prepared = false
    }).finally(() => this.set({ engine: undefined }))
  }

  async #run(task: DocumentTask): Promise<Blob> {
    return (await this.#pool.run(task, (current) => this.#progress(current))) as Blob
  }

  #progress(current: Progress): void {
    // The light work knows nothing about the engine.
    if (current.engine || this.#pool === this.#converter) this.set({ engine: current.engine ? current.value : undefined })
    if (this.get().conversion && this.#pool === this.#converter) this.#report({ current })
  }

  #report(change: Partial<NonNullable<State['conversion']>>): void {
    this.set({ conversion: { ...this.get().conversion!, ...change } })
  }

  #change(id: string, change: Partial<Doc>): void {
    this.set({ documents: this.get().documents.map((doc) => (doc.id === id ? { ...doc, ...change } : doc)) })
  }

  #forgetResults(): void {
    this.#results = []
    if (this.get().conversion) this.set({ conversion: undefined })
  }
}
