import { engineUrl } from '../../../lib/engines.ts'
import { serve } from '../../../lib/worker-host.ts'
import { identify } from '../lib/inspect.ts'
import { convertOffice, type Conversion } from '../lib/office.ts'
import { protectDocx, unlockDocx } from '../lib/encryption.ts'
import { inspectPdf, joinPdfs, protectPdf, unlockPdf } from '../lib/qpdf.ts'
import { MIME, type ConvertTask, type DocumentFormat, type DocumentResult, type DocumentTask, type Inspected, type JoinTask, type Progress } from '../lib/tasks.ts'

type Report = (progress: Progress) => void

serve<DocumentTask, DocumentResult, Progress>((task, onProgress) => {
  if (task.type === 'inspect') return inspect(task.file)
  return task.type === 'join' ? join(task) : convert(task, onProgress)
})

const bytesOf = async (file: Blob): Promise<Uint8Array> => new Uint8Array(await file.arrayBuffer())

async function inspect(file: File): Promise<Inspected> {
  const data = await bytesOf(file)
  const found = identify(data)
  return found.format === 'pdf' ? { ...found, ...(await inspectPdf(data)) } : found
}

async function join({ files, newPassword }: JoinTask): Promise<Blob> {
  return finish(await joinPdfs(await Promise.all(files.map(bytesOf))), 'pdf', newPassword)
}

async function convert({ file, from, to, password, newPassword }: ConvertTask, onProgress: Report): Promise<Blob> {
  const data = await bytesOf(file)
  const open = await unlock(data, from, password)
  const result = await (from === 'pdf' ? convertPdf(open, to, onProgress) : convertWord(open, { from, to }, onProgress))
  return finish(result, to, newPassword)
}

async function unlock(data: Uint8Array, format: DocumentFormat, password?: string): Promise<Uint8Array> {
  if (password === undefined) return data
  return format === 'pdf' ? unlockPdf(data, password) : unlockDocx(data, password)
}

async function convertPdf(data: Uint8Array, to: DocumentFormat, onProgress: Report): Promise<Uint8Array> {
  if (to === 'pdf') return data
  const docx = await rebuild(data, onProgress)
  return to === 'docx' ? docx : convertOffice(docx, { from: 'docx', to }, onProgress)
}

async function convertWord(data: Uint8Array, conversion: Conversion, onProgress: Report): Promise<Uint8Array> {
  return conversion.from === conversion.to ? data : convertOffice(data, conversion, onProgress)
}

async function finish(data: Uint8Array, format: DocumentFormat, password?: string): Promise<Blob> {
  const protect = format === 'pdf' ? protectPdf : protectDocx
  const file = password ? await protect(data, password) : data
  return new Blob([file as Uint8Array<ArrayBuffer>], { type: MIME[format] })
}

/** Writes a Word file from the pages of a PDF. */
async function rebuild(data: Uint8Array, onProgress: Report): Promise<Uint8Array> {
  const [{ openPdf, readPage }, { layOut }, { writeDocx }] = await Promise.all([import('../lib/pdf-read.ts'), import('../lib/layout.ts'), import('../lib/docx-write.ts')])
  const { pdf, close } = await openPdf(data, engineUrl)
  const pages = []
  for (let number = 1; number <= pdf.numPages; number++) {
    const page = await pdf.getPage(number)
    pages.push(layOut(await readPage(page)))
    page.cleanup()
    onProgress({ engine: false, value: number / pdf.numPages })
  }
  close()
  return writeDocx(pages)
}
