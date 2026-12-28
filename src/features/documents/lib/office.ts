import { engineUrl, getEngineFiles } from '../../../lib/engines.ts'
import { AppError } from '../../../lib/errors.ts'
import type { DocumentFormat, Progress } from './tasks.ts'

const PARTS = [
  { url: engineUrl('office/soffice.wasm'), size: 147_416_331 },
  { url: engineUrl('office/soffice.data'), size: 55_580_956 },
]

interface Reply {
  type: string
  id?: number
  data?: Uint8Array<ArrayBuffer>
  error?: string
}

export interface Conversion {
  from: DocumentFormat
  to: DocumentFormat
}

let engine: Promise<Worker> | undefined

/** Sends a request to LibreOffice and waits for its answer. */
function ask(worker: Worker, message: object, wanted: string[]): Promise<Reply> {
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.type === 'error') reject(new Error(data.error))
      else if (wanted.includes(data.type)) resolve(data)
    }
    worker.onerror = () => reject(new AppError('memory'))
    worker.postMessage({ id: 1, ...message })
  })
}

async function start(onProgress: (progress: Progress) => void): Promise<Worker> {
  // It needs memory shared between threads, which very old browsers do not have.
  if (!self.crossOriginIsolated) throw new AppError('codec')
  const parts = await getEngineFiles(PARTS, (value) => onProgress({ engine: true, value }))
  // Starting it takes long on a phone, also when it was already downloaded.
  onProgress({ engine: true, value: 1 })
  const [sofficeWasm, sofficeData] = parts.map((part) => URL.createObjectURL(part))
  const worker = new Worker(engineUrl('office/quiet-worker.js'))
  await new Promise((resolve, reject) => {
    worker.onmessage = resolve
    worker.onerror = () => reject(new AppError('network'))
  })
  try {
    await ask(worker, { type: 'init', sofficeJs: engineUrl('office/soffice.js'), sofficeWorkerJs: engineUrl('office/soffice.worker.js'), sofficeWasm, sofficeData }, ['ready'])
  } catch (error) {
    worker.terminate()
    throw new AppError('memory', { cause: error })
  }
  onProgress({ engine: false, value: 0 })
  return worker
}

/** Starts LibreOffice, which stays loaded for the next files. */
export function prepareOffice(onProgress: (progress: Progress) => void): Promise<Worker> {
  engine ??= start(onProgress)
  return engine.catch((error: unknown) => {
    engine = undefined
    throw error
  })
}

export async function convertOffice(data: Uint8Array, { from, to }: Conversion, onProgress: (progress: Progress) => void): Promise<Uint8Array> {
  const worker = await prepareOffice(onProgress)
  try {
    const { data: result } = await ask(worker, { type: 'convert', inputData: data, inputExt: from, outputFormat: to }, ['result'])
    return result!
  } catch (error) {
    throw error instanceof AppError ? error : new AppError('unreadable', { cause: error })
  }
}
