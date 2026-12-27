import { engineUrl } from '../../../lib/engines.ts'
import { AppError } from '../../../lib/errors.ts'
import { serve } from '../../../lib/worker-host.ts'
import { identify } from '../lib/inspect.ts'
import { convertOffice, prepareOffice, type Conversion } from '../lib/office.ts'
import { openDocx, type WordFile } from '../lib/docx-file.ts'
import { protectDocx, unlockDocx } from '../lib/encryption.ts'
import { inspectPdf, joinPdfs, protectPdf, unlockPdf } from '../lib/qpdf.ts'
import { MIME, type ConvertTask, type DocumentFormat, type DocumentResult, type DocumentTask, type Inspected, type JoinTask, type Progress } from '../lib/tasks.ts'

type Report = (progress: Progress) => void

serve<DocumentTask, DocumentResult, Progress>(async (task, onProgress) => {
  switch (task.type) {
    case 'inspect':
      return inspect(task.file)
    case 'join':
      return join(task, onProgress)
    case 'convert':
      return convert(task, onProgress)
    case 'prepare':
      await prepareOffice(onProgress)
      return undefined
    case 'measure':
      return (await import('../lib/pdf-view.ts')).pageSizes(task.key, task.file)
    case 'paint':
      return (await import('../lib/pdf-view.ts')).paintPage(task.key, task.file, task.number, task.width)
  }
})

const bytesOf = async (file: Blob): Promise<Uint8Array> => new Uint8Array(await file.arrayBuffer())

async function inspect(file: File): Promise<Inspected> {
  const data = await bytesOf(file)
  const found = identify(data)
  return found.format === 'pdf' ? { ...found, ...(await inspectPdf(data)) } : found
}

async function join({ files, to, newPassword }: JoinTask, onProgress: Report): Promise<Blob> {
  const parts = await Promise.all(files.map(bytesOf))
  if (to === 'pdf') return finish(await joinPdfs(parts), to, newPassword)
  const { joinDocx } = await import('../lib/docx-join.ts')
  const opened: WordFile[] = []
  for (const part of parts) opened.push(openDocx(part) ?? (await rewrite(part, onProgress)))
  const docx = joinDocx(opened)
  return finish(to === 'docx' ? docx : await convertOffice(docx, { from: 'docx', to }, onProgress), to, newPassword)
}

/** LibreOffice writes the unusual Word files again in the common way. */
async function rewrite(data: Uint8Array, onProgress: Report): Promise<WordFile> {
  const file = openDocx(await convertOffice(data, { from: 'docx', to: 'docx' }, onProgress))
  if (!file) throw new AppError('unreadable')
  return file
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
  const [{ openPdf, readPage }, { layOut }, { framesOf }, { writeDocx }] = await Promise.all([import('../lib/pdf-read.ts'), import('../lib/layout.ts'), import('../lib/exact.ts'), import('../lib/docx-write.ts')])
  const { pdf, close } = await openPdf(data, engineUrl)
  const pages = []
  for (let number = 1; number <= pdf.numPages; number++) {
    const page = await pdf.getPage(number)
    const content = await readPage(page)
    const layout = layOut(content)
    // Forms and formulas mix texts and lines in ways that paragraphs cannot follow.
    pages.push(layout.tangled ? { width: content.width, height: content.height, background: await content.paintBackground!(), frames: framesOf(content) } : layout)
    page.cleanup()
    onProgress({ engine: false, value: number / pdf.numPages })
  }
  close()
  return writeDocx(pages)
}
