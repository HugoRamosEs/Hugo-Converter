import { AppError, type ErrorCode } from './errors.ts'
import type { WorkerReply } from './worker-pool.ts'

function codeOf(error: unknown): ErrorCode {
  if (error instanceof AppError) return error.code
  // Browsers and WebAssembly report a lack of memory with these errors.
  return error instanceof RangeError || error instanceof WebAssembly.RuntimeError ? 'memory' : 'unreadable'
}

/** Worker side of WorkerPool: answers every task with its result or an error code. */
export function serve<Task, Value, Progress = number>(run: (task: Task, onProgress: (progress: Progress) => void) => Promise<Value>): void {
  const reply = (message: WorkerReply<Value, Progress>, transfer: Transferable[] = []) => self.postMessage(message, { transfer })
  self.onmessage = async ({ data }: MessageEvent<Task>) => {
    try {
      const value = await run(data, (progress) => reply({ type: 'progress', progress }))
      // Pictures move to the page without being copied.
      reply({ type: 'done', value }, value instanceof ImageBitmap ? [value] : [])
    } catch (error) {
      console.error(error)
      reply({ type: 'error', code: codeOf(error) })
    }
  }
}
