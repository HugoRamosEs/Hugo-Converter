import { AppError, type ErrorCode } from './errors.ts'

/** True when a task ended because the user stopped it. */
export const isCancelled = (error: unknown): boolean => error instanceof DOMException && error.name === 'AbortError'

export const codeOf = (error: unknown): ErrorCode => (error instanceof AppError ? error.code : 'unreadable')

export type WorkerReply<Value, Progress> = { type: 'progress'; progress: Progress } | { type: 'done'; value: Value } | { type: 'error'; code: ErrorCode }

interface Waiting<Task, Value, Progress> {
  task: Task
  onProgress?: (progress: Progress) => void
  resolve: (value: Value) => void
  reject: (error: unknown) => void
}

/** Runs tasks on a few workers, one task each, and reuses them. */
export class WorkerPool<Task, Value, Progress = number> {
  readonly #create: () => Worker
  readonly #size: number
  readonly #idle: Worker[] = []
  readonly #busy = new Map<Worker, Waiting<Task, Value, Progress>>()
  #queue: Waiting<Task, Value, Progress>[] = []

  constructor(create: () => Worker, size: number) {
    this.#create = create
    this.#size = size
  }

  run(task: Task, onProgress?: (progress: Progress) => void): Promise<Value> {
    return new Promise((resolve, reject) => {
      this.#queue.push({ task, onProgress, resolve, reject })
      this.#next()
    })
  }

  /** Cancels every task. */
  stop(): void {
    const tasks = [...this.#busy.values(), ...this.#queue]
    for (const worker of this.#busy.keys()) worker.terminate()
    this.#busy.clear()
    this.#queue = []
    for (const { reject } of tasks) reject(new DOMException('Cancelled', 'AbortError'))
  }

  #next(): void {
    if (!this.#queue.length || this.#busy.size >= this.#size) return
    const worker = this.#idle.pop() ?? this.#create()
    const waiting = this.#queue.shift()!
    this.#busy.set(worker, waiting)

    worker.onmessage = ({ data }: MessageEvent<WorkerReply<Value, Progress>>) => {
      if (data.type === 'progress') return waiting.onProgress?.(data.progress)
      this.#busy.delete(worker)
      if (data.type === 'done') {
        this.#idle.push(worker)
        waiting.resolve(data.value)
      } else {
        // A worker that failed may be in a bad state, so it is not used again.
        worker.terminate()
        waiting.reject(new AppError(data.code))
      }
      this.#next()
    }
    worker.onerror = (event) => {
      event.preventDefault()
      worker.terminate()
      this.#busy.delete(worker)
      waiting.reject(new AppError('memory'))
      this.#next()
    }
    worker.postMessage(waiting.task)
  }
}
