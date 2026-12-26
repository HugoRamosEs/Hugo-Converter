import { BufferTarget, StreamTarget, type StreamTargetChunk, type Target } from 'mediabunny'

export interface FileSink {
  target: Target
  toFile: (type: string) => Promise<File>
  /** Frees the space of a file that was not finished. */
  discard: () => Promise<void>
}

interface SyncFile {
  write: (data: Uint8Array, options: { at: number }) => number
  close: () => void
}
// TypeScript only lists this method in its worker library.
type SyncFileHandle = FileSystemFileHandle & { createSyncAccessHandle?: () => Promise<SyncFile> }

/** Writes to the browser's private disk so 4K videos do not fill up memory. Falls back to memory. */
export async function openSink(folder: string): Promise<FileSink> {
  try {
    const root = await navigator.storage.getDirectory()
    const directory = await root.getDirectoryHandle(folder, { create: true })
    const handle = await directory.getFileHandle(crypto.randomUUID(), { create: true })
    return {
      target: new StreamTarget(await openStream(handle), { chunked: true }),
      toFile: () => handle.getFile(),
      discard: () => directory.removeEntry(handle.name).catch(() => {}),
    }
  } catch {
    const target = new BufferTarget()
    return { target, toFile: async (type) => new File([target.buffer!], 'file', { type }), discard: async () => {} }
  }
}

/** Direct access writes in place, which is faster and also works in older Safari versions. */
async function openStream(handle: SyncFileHandle): Promise<WritableStream<StreamTargetChunk>> {
  if (!handle.createSyncAccessHandle) return handle.createWritable()
  const file = await handle.createSyncAccessHandle()
  return new WritableStream({
    write({ data, position }) {
      if (file.write(data, { at: position }) < data.length) throw new DOMException('Disk full', 'QuotaExceededError')
    },
    close: () => file.close(),
    abort: () => file.close(),
  })
}

/** Reserves a folder for this tab and deletes the ones left by closed tabs. */
export async function openFolder(): Promise<string> {
  const folder = crypto.randomUUID()
  // The lock lasts as long as the tab, which tells other tabs it is in use.
  await new Promise<void>((resolve) => {
    void navigator.locks.request(folder, () => {
      resolve()
      return new Promise(() => {})
    })
  })
  void removeAbandoned().catch(() => {})
  return folder
}

async function removeAbandoned(): Promise<void> {
  const root = await navigator.storage.getDirectory()
  for await (const name of root.keys()) {
    await navigator.locks.request(name, { ifAvailable: true }, async (lock) => {
      if (lock) await root.removeEntry(name, { recursive: true })
    })
  }
}

export async function emptyFolder(folder: string): Promise<void> {
  const root = await navigator.storage.getDirectory()
  await root.removeEntry(folder, { recursive: true })
}

export function saveFile(file: Blob, name: string): void {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}
