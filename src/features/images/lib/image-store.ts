import { setBusy } from '../../../lib/busy.ts'
import type { ErrorCode } from '../../../lib/errors.ts'
import { saveFiles } from '../../../lib/files.ts'
import { Store } from '../../../lib/store.ts'
import { codeOf, isCancelled, WorkerPool } from '../../../lib/worker-pool.ts'
import { NO_EDITS, type Edits } from './edits.ts'
import { outputName, type Settings } from './output.ts'
import { toReadable } from './readable.ts'
import type { Converted, Cutout, CutoutTask, ImageResult, ImageTask, Opened } from './tasks.ts'

export interface Picture {
  id: string
  file: File
  /** Missing until the file is read. */
  opened?: Opened & { url: string }
  edits: Edits
  cutout?: Cutout & { url: string }
  error?: ErrorCode
}

export interface State {
  pictures: Picture[]
  activeId?: string
  /** Work on the backgrounds. `progress` goes from 0 to 1 while the model downloads. */
  cutting?: { ids: string[]; progress: number }
  cutError?: ErrorCode
  conversion?: { status: 'running' | 'done'; done: number; total: number; before: number; after: number; failed: ErrorCode[] }
}

export const EMPTY: State = { pictures: [] }

const imageWorker = () => new Worker(new URL('../worker/image.worker.ts', import.meta.url), { type: 'module' })
const cutoutWorker = () => new Worker(new URL('../worker/cutout.worker.ts', import.meta.url), { type: 'module' })

// Every worker holds whole pictures in memory, so more than four could fill a phone.
const poolSize = () => Math.min(Math.max(Math.floor((navigator.hardwareConcurrency || 4) / 2), 2), 4)

/** Pictures being edited and the work done on them. */
export class ImageStore extends Store<State> {
  readonly #images = new WorkerPool<ImageTask, ImageResult>(imageWorker, poolSize())
  readonly #cutter = new WorkerPool<CutoutTask, Cutout | undefined>(cutoutWorker, 1)
  #results: { name: string; file: Blob }[] = []

  constructor() {
    super(EMPTY)
  }

  async add(files: File[], edits = NO_EDITS): Promise<void> {
    const added = files.map((file): Picture => ({ id: crypto.randomUUID(), file, edits }))
    this.#forgetResults()
    this.set({ pictures: [...this.get().pictures, ...added], activeId: added[0]?.id ?? this.get().activeId })
    await Promise.all(
      added.map(async ({ id, file }) => {
        try {
          const opened = (await this.#images.run({ type: 'open', file: await toReadable(file) })) as Opened
          this.#change(id, { opened: { ...opened, url: URL.createObjectURL(opened.preview) } })
          if (edits.cutout) void this.#cutMissing()
        } catch (error) {
          this.#change(id, { error: codeOf(error) })
        }
      }),
    )
  }

  select(activeId: string): void {
    this.set({ activeId })
  }

  remove(id: string): void {
    const { pictures, activeId } = this.get()
    const index = pictures.findIndex((picture) => picture.id === id)
    release(pictures[index])
    const rest = pictures.toSpliced(index, 1)
    this.#forgetResults()
    this.set({ pictures: rest, activeId: activeId === id ? (rest[index] ?? rest.at(-1))?.id : activeId })
  }

  clear(): void {
    this.#images.stop()
    this.#cutter.stop()
    this.get().pictures.forEach(release)
    this.#forgetResults()
    this.set({ pictures: [], activeId: undefined, cutting: undefined, cutError: undefined })
  }

  /** Downloads the model that finds the backgrounds before it is needed, so the wait is shorter. */
  prepareCutout(): void {
    // A failure is told when a picture needs it.
    void this.#cut().catch(() => {})
  }

  edit(id: string, edits: Edits): void {
    this.#forgetResults()
    this.#change(id, { edits })
    if (edits.cutout) void this.#cutMissing()
  }

  /** Gives every picture the same edits. */
  editAll(edits: Edits): void {
    this.#forgetResults()
    this.set({ pictures: this.get().pictures.map((picture) => ({ ...picture, edits })) })
    if (edits.cutout) void this.#cutMissing()
  }

  /** Results are thrown away when anything they depend on changes. */
  settingsChanged(): void {
    this.#forgetResults()
  }

  async convert(settings: Settings, zipName: string): Promise<void> {
    const pictures = this.get().pictures.filter(({ opened }) => opened)
    const conversion = { status: 'running' as const, done: 0, total: pictures.length, before: 0, after: 0, failed: [] as ErrorCode[] }
    this.#results = []
    this.set({ conversion })
    setBusy(this, true)
    try {
      const files = await Promise.all(pictures.map((picture) => this.#convertOne(picture, settings)))
      this.#results = files.filter((file) => file !== undefined)
      this.set({ conversion: { ...this.get().conversion!, status: 'done' } })
      if (this.#results.length) await this.save(zipName)
    } catch (error) {
      if (!isCancelled(error)) throw error
    } finally {
      setBusy(this, false)
    }
  }

  cancel(): void {
    this.#images.stop()
    this.#forgetResults()
  }

  save(zipName: string): Promise<void> {
    return saveFiles(this.#results, zipName)
  }

  async #convertOne({ file: original, opened, edits, cutout }: Picture, settings: Settings) {
    const report = (change: { before: number; after: number; failed: ErrorCode[] }) => {
      const { done, before, after, failed, ...rest } = this.get().conversion!
      this.set({ conversion: { ...rest, done: done + 1, before: before + change.before, after: after + change.after, failed: [...failed, ...change.failed] } })
    }
    try {
      const { file } = (await this.#images.run({ type: 'convert', source: opened!.source, original, edits, mask: cutout?.mask, settings })) as Converted
      report({ before: original.size, after: file.size, failed: [] })
      return { name: outputName(original.name, settings.format), file }
    } catch (error) {
      if (isCancelled(error)) throw error
      report({ before: 0, after: 0, failed: [codeOf(error)] })
    }
  }

  /** Removes the backgrounds that were asked for, one by one. */
  async #cutMissing(): Promise<void> {
    if (this.get().cutting) return
    const pending = () => this.get().pictures.filter(({ edits, cutout, opened }) => edits.cutout && !cutout && opened)
    setBusy(this.#cutter, true)
    this.set({ cutError: undefined })
    try {
      for (let [next] = pending(); next; [next] = pending()) {
        const { id, opened } = next
        this.set({ cutting: { ids: pending().map((picture) => picture.id), progress: this.get().cutting?.progress ?? 0 } })
        const cutout = (await this.#cut(opened))!
        this.#change(id, { cutout: { ...cutout, url: URL.createObjectURL(cutout.preview) } })
      }
    } catch (error) {
      if (isCancelled(error)) return
      const pictures = this.get().pictures.map((picture) => (picture.cutout ? picture : { ...picture, edits: { ...picture.edits, cutout: false } }))
      this.set({ pictures, cutError: codeOf(error) })
    } finally {
      setBusy(this.#cutter, false)
      this.set({ cutting: undefined })
    }
  }

  #cut(opened?: Opened): Promise<Cutout | undefined> {
    const picture = opened && { source: opened.source, preview: opened.preview }
    return this.#cutter.run({ picture, gpu: matchMedia('(pointer: fine)').matches }, (progress) => {
      const { cutting } = this.get()
      if (cutting) this.set({ cutting: { ...cutting, progress } })
    })
  }

  #change(id: string, change: Partial<Picture>): void {
    this.set({ pictures: this.get().pictures.map((picture) => (picture.id === id ? { ...picture, ...change } : picture)) })
  }

  #forgetResults(): void {
    this.#results = []
    if (this.get().conversion) this.set({ conversion: undefined })
  }
}

function release(picture?: Picture): void {
  if (picture?.opened) URL.revokeObjectURL(picture.opened.url)
  if (picture?.cutout) URL.revokeObjectURL(picture.cutout.url)
}
