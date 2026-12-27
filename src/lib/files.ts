import { safeName } from './format.ts'
import { crc32, createZip, ZIP_LIMIT } from './zip.ts'

export function saveFile(file: Blob, name: string): void {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

/** Saves one file as it is, or several in a ZIP. */
export async function saveFiles(files: { name: string; file: Blob }[], zipName: string): Promise<void> {
  const total = files.reduce((sum, { file }) => sum + file.size, 0)
  if (files.length === 1 || total >= ZIP_LIMIT) return files.forEach(({ file, name }) => saveFile(file, name))
  const entries = await Promise.all(files.map(async (entry) => ({ ...entry, crc: await crc32(entry.file) })))
  saveFile(createZip(entries), `${safeName(zipName)}.zip`)
}
