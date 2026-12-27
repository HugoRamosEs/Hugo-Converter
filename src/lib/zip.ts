export interface ZipEntry {
  name: string
  file: Blob
  crc: number
}

const LOCAL_HEADER = 30
const CENTRAL_HEADER = 46
const END_RECORD = 22
const UTF8_NAMES = 0x0800
/** Sizes above this need ZIP64, which this writer does not support. */
export const ZIP_LIMIT = 0xffff0000

const TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let value = byte
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1
  return value
})

export async function crc32(file: Blob): Promise<number> {
  let crc = 0xffffffff
  const reader = file.stream().getReader()
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    const bytes = part.value
    // Reading by index is twice as fast here as a for-of loop.
    let index = 0
    while (index < bytes.length) {
      crc = TABLE[(crc ^ bytes[index]!) & 0xff]! ^ (crc >>> 8)
      index++
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function dosDateTime(date: Date): number {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  return ((day << 16) | time) >>> 0
}

/** Adds " (2)", " (3)"… to repeated names. */
export function uniqueNames(names: string[]): string[] {
  const used = new Set<string>()
  return names.map((name) => {
    const dot = name.lastIndexOf('.')
    let candidate = name
    let copy = 1
    while (used.has(candidate.toLowerCase())) {
      copy++
      candidate = `${name.slice(0, dot)} (${copy})${name.slice(dot)}`
    }
    used.add(candidate.toLowerCase())
    return candidate
  })
}

/** Builds an uncompressed ZIP. Audio and video do not shrink, and files stay on disk instead of in memory. */
export function createZip(entries: ZipEntry[], date = new Date()): Blob {
  const names = uniqueNames(entries.map(({ name }) => name)).map((name) => new TextEncoder().encode(name))
  const modified = dosDateTime(date)
  const parts: BlobPart[] = []
  const directory: BlobPart[] = []
  let offset = 0
  let directorySize = 0

  entries.forEach(({ file, crc }, index) => {
    const name = names[index]!
    const local = new DataView(new ArrayBuffer(LOCAL_HEADER))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint16(6, UTF8_NAMES, true)
    local.setUint32(10, modified, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, file.size, true)
    local.setUint32(22, file.size, true)
    local.setUint16(26, name.length, true)

    const central = new DataView(new ArrayBuffer(CENTRAL_HEADER))
    central.setUint32(0, 0x02014b50, true)
    central.setUint16(4, 20, true)
    // The central entry repeats the local header fields, shifted by two bytes.
    new Uint8Array(central.buffer).set(new Uint8Array(local.buffer, 4, 24), 6)
    central.setUint32(42, offset, true)

    parts.push(local.buffer, name, file)
    directory.push(central.buffer, name)
    offset += LOCAL_HEADER + name.length + file.size
    directorySize += CENTRAL_HEADER + name.length
  })

  const end = new DataView(new ArrayBuffer(END_RECORD))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, entries.length, true)
  end.setUint16(10, entries.length, true)
  end.setUint32(12, directorySize, true)
  end.setUint32(16, offset, true)
  return new Blob([...parts, ...directory, end.buffer], { type: 'application/zip' })
}
