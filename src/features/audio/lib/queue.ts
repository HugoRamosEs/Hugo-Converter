import type { Job, JobMessage, OutputFormat, Settings } from './jobs.ts'
import { fileName, safeName } from '../../../lib/format.ts'
import type { ErrorCode } from '../../../lib/errors.ts'
import type { Track } from '../../../lib/types.ts'
import { createZip, ZIP_LIMIT, type ZipEntry } from '../../../lib/zip.ts'
import { setBusy } from '../../../lib/busy.ts'
import { saveFile } from '../../../lib/files.ts'
import { emptyFolder, openFolder } from './storage.ts'

export interface Item {
  track: Track
  state: 'waiting' | 'active' | 'done' | 'error'
  /** From 0 to 1. */
  progress: number
  received: number
  total: number
  /** True while YouTube refuses requests and the download waits. */
  blocked: boolean
  error?: ErrorCode
  result?: ZipEntry
}

export interface Snapshot {
  running: boolean
  items: ReadonlyMap<string, Item>
}

export const EMPTY: Snapshot = { running: false, items: new Map() }

const PUBLISH_MS = 120

/** MP3 needs the processor, so it runs one per core, up to five. Video already fills the connection. */
function atOnce(format: OutputFormat): number {
  if (format === 'mp4') return 2
  if (format === 'm4a') return 4
  return Math.min(Math.max(navigator.hardwareConcurrency || 4, 2), 5)
}

const createWorker = () => new Worker(new URL('../worker/convert.worker.ts', import.meta.url), { type: 'module' })

/** Downloads a list of tracks, a few at a time, on workers that are reused. */
export class DownloadQueue {
  #snapshot = EMPTY
  #settings!: Settings
  #zipName: string | null = null
  #folder?: Promise<string>
  readonly #busy = new Map<string, Worker>()
  readonly #idle: Worker[] = []
  readonly #progress = new Map<string, Partial<Item>>()
  #publishing = false
  readonly #listeners = new Set<() => void>()

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  readonly getSnapshot = (): Snapshot => this.#snapshot

  /** Loads one worker ahead of time, so the first download starts at once. */
  prepare(): void {
    if (!this.#idle.length && !this.#busy.size) this.#idle.push(createWorker())
  }

  /** Starts a new batch. With a ZIP name, all files are saved together at the end. */
  start(tracks: Track[], settings: Settings, zipName: string | null): void {
    this.reset()
    this.#settings = settings
    this.#zipName = zipName
    const items = tracks.map((track): [string, Item] => [track.id, { track, state: 'waiting', progress: 0, received: 0, total: 0, blocked: false }])
    this.#publish({ running: true, items: new Map(items) })
    void this.#fill()
  }

  /** Tries the failed tracks again and keeps the finished ones. */
  retry(): void {
    const items = new Map(this.#snapshot.items)
    for (const [id, item] of items) {
      if (item.state === 'error') items.set(id, { ...item, state: 'waiting', progress: 0, received: 0, total: 0, blocked: false, error: undefined })
    }
    this.#publish({ running: true, items })
    void this.#fill()
  }

  reset(): void {
    for (const worker of this.#busy.values()) worker.terminate()
    this.#busy.clear()
    this.#progress.clear()
    const previous = this.#folder
    this.#folder = undefined
    // Wait a minute so the browser can finish copying the last download.
    if (previous) setTimeout(() => void previous.then(emptyFolder).catch(() => {}), 60_000)
    this.#publish(EMPTY)
  }

  /** Saves what is ready: one file, or a ZIP when there are several. */
  save(): void {
    const entries = [...this.#snapshot.items.values()].flatMap(({ result }) => result ?? [])
    const total = entries.reduce((sum, { file }) => sum + file.size, 0)
    if (this.#zipName && entries.length > 1 && total < ZIP_LIMIT) {
      saveFile(createZip(entries), `${safeName(this.#zipName)}.zip`)
    } else {
      entries.forEach(({ file, name }) => saveFile(file, name))
    }
  }

  async #fill(): Promise<void> {
    const batch = (this.#folder ??= openFolder())
    const folder = await batch
    // The batch may have been cancelled while the folder was opening.
    if (batch !== this.#folder) return

    for (const [id, item] of this.#snapshot.items) {
      if (this.#busy.size >= atOnce(this.#settings.format)) return
      if (item.state === 'waiting') this.#run(id, item.track, folder)
    }
    if (this.#busy.size === 0 && this.#snapshot.running) {
      // One worker stays ready; the rest free their memory.
      for (const worker of this.#idle.splice(1)) worker.terminate()
      this.#publish({ ...this.#snapshot, running: false })
      this.save()
    }
  }

  #run(id: string, track: Track, folder: string): void {
    const worker = this.#idle.pop() ?? createWorker()
    const finish = (change: Partial<Item>) => {
      this.#busy.delete(id)
      // A worker that failed may be in a bad state, so it is not used again.
      if (change.state === 'done') this.#idle.push(worker)
      else worker.terminate()
      this.#progress.delete(id)
      this.#update(id, change)
      void this.#fill()
    }
    worker.onmessage = ({ data }: MessageEvent<JobMessage>) => {
      if (data.type === 'progress') {
        const { received, total, blocked } = data
        this.#progress.set(id, { received, total, blocked, progress: total ? Math.min(received / total, 1) : 0 })
        if (!this.#publishing) setTimeout(() => this.#publishProgress(), PUBLISH_MS)
        this.#publishing = true
      } else if (data.type === 'done') {
        const result = { name: fileName(track, this.#settings.format), file: data.file, crc: data.crc }
        finish({ state: 'done', progress: 1, result })
      } else {
        finish({ state: 'error', error: data.code })
      }
    }
    worker.onerror = () => finish({ state: 'error', error: 'network' })
    this.#busy.set(id, worker)
    this.#update(id, { state: 'active' })
    worker.postMessage({ ...this.#settings, track, folder, checksum: this.#zipName !== null } satisfies Job)
  }

  #update(id: string, change: Partial<Item>): void {
    const item = this.#snapshot.items.get(id)
    if (item) this.#publish({ ...this.#snapshot, items: new Map(this.#snapshot.items).set(id, { ...item, ...change }) })
  }

  /** Joins the progress of every worker in one update, so long lists stay smooth. */
  #publishProgress(): void {
    this.#publishing = false
    if (!this.#progress.size) return
    const items = new Map(this.#snapshot.items)
    for (const [id, change] of this.#progress) {
      const item = items.get(id)
      if (item) items.set(id, { ...item, ...change })
    }
    this.#progress.clear()
    this.#publish({ ...this.#snapshot, items })
  }

  #publish(snapshot: Snapshot): void {
    this.#snapshot = snapshot
    setBusy(this, snapshot.running)
    this.#listeners.forEach((listener) => listener())
  }
}
