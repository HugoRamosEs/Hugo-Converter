import { setBusy } from '../../../lib/busy.ts'
import type { ErrorCode } from '../../../lib/errors.ts'
import { saveFiles } from '../../../lib/files.ts'
import { Store } from '../../../lib/store.ts'
import { codeOf, isCancelled, WorkerPool } from '../../../lib/worker-pool.ts'
import { actionFor, canProtect, outputName, type Settings } from './plan.ts'
import type { DocumentResult, DocumentTask, Inspected, Progress } from './tasks.ts'

export interface Doc {
  id: string
  file: File
  /** Missing until the file is read. */
  info?: Inspected
  /** Password that opens it, when it has one. */
  password: string
  error?: ErrorCode
}

export type ReadyDoc = Doc & { info: Inspected }

export interface State {
  documents: Doc[]
  conversion?: { status: 'running' | 'done'; done: number; total: number; current: Progress; failed: number; saved: boolean }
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
  #results: { name: string; file: Blob }[] = []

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
          this.#change(id, { info: (await this.#readers.run({ type: 'inspect', file })) as Inspected })
        } catch (error) {
          this.#change(id, { error: codeOf(error) })
        }
      }),
    )
  }

  remove(id: string): void {
    this.#forgetResults()
    this.set({ documents: this.get().documents.filter((doc) => doc.id !== id) })
  }

  clear(): void {
    this.#readers.stop()
    this.#forgetResults()
    this.set(EMPTY)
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
    this.#change(id, { password, error: undefined })
  }

  /** Results are thrown away when anything they depend on changes. */
  settingsChanged(): void {
    this.#forgetResults()
  }

  async convert(settings: Settings, joinedName: string, zipName: string): Promise<void> {
    const documents = this.get().documents.filter(isReady)
    const join = actionFor(documents.map(({ info }) => info), settings) === 'join'
    const newPassword = settings.protect && canProtect(settings.output) ? settings.password : undefined
    this.#results = []
    this.set({ conversion: { status: 'running', done: 0, total: documents.length, current: NOT_STARTED, failed: 0, saved: false } })
    setBusy(this, true)
    try {
      const files = await Promise.all(documents.map((doc) => this.#convertOne(doc, settings.output, join ? undefined : newPassword)))
      this.#results = files.filter((file) => file !== undefined)
      if (join) {
        // A joined document with a missing part would be a bad surprise.
        const complete = this.#results.length === documents.length
        this.#results = complete ? [{ name: `${joinedName}.pdf`, file: await this.#run({ type: 'join', files: this.#results.map(({ file }) => file), newPassword }) }] : []
      }
      this.#report({ status: 'done', saved: this.#results.length > 0 })
      if (this.#results.length) await this.save(zipName)
    } catch (error) {
      if (isCancelled(error)) return
      this.#results = []
      this.#report({ status: 'done', failed: documents.length })
    } finally {
      setBusy(this, false)
    }
  }

  cancel(): void {
    this.#converter.stop()
    this.#forgetResults()
  }

  save(zipName: string): Promise<void> {
    return saveFiles(this.#results, zipName)
  }

  async #convertOne({ id, file, info, password }: ReadyDoc, output: Settings['output'], newPassword?: string) {
    try {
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

  async #run(task: DocumentTask): Promise<Blob> {
    return (await this.#converter.run(task, (current) => this.#report({ current }))) as Blob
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
