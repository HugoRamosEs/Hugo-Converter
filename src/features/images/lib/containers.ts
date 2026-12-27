import { AppError } from '../../../lib/errors.ts'

const ICON_ENTRY = 16
const BMP_HEADER = 54

/** Joins several PNG images in one icon file, which all current systems read. */
export function encodeIco(images: { size: number; png: Uint8Array }[]): Blob {
  const header = new DataView(new ArrayBuffer(6 + ICON_ENTRY * images.length))
  header.setUint16(2, 1, true)
  header.setUint16(4, images.length, true)
  let offset = header.byteLength
  images.forEach(({ size, png }, index) => {
    const entry = 6 + ICON_ENTRY * index
    // A stored 0 means 256.
    header.setUint8(entry, size % 256)
    header.setUint8(entry + 1, size % 256)
    header.setUint16(entry + 4, 1, true)
    header.setUint16(entry + 6, 32, true)
    header.setUint32(entry + 8, png.length, true)
    header.setUint32(entry + 12, offset, true)
    offset += png.length
  })
  return new Blob([header, ...images.map(({ png }) => png as Uint8Array<ArrayBuffer>)], { type: 'image/x-icon' })
}

/** Writes an uncompressed 24-bit bitmap. */
export function encodeBmp({ data, width, height }: Pick<ImageData, 'data' | 'width' | 'height'>): Blob {
  const stride = Math.ceil((width * 3) / 4) * 4
  const size = BMP_HEADER + stride * height
  if (size > 0xffffffff) throw new AppError('memory')
  const bytes = new Uint8Array(size)
  const header = new DataView(bytes.buffer)
  header.setUint16(0, 0x424d)
  header.setUint32(2, size, true)
  header.setUint32(10, BMP_HEADER, true)
  header.setUint32(14, 40, true)
  header.setInt32(18, width, true)
  header.setInt32(22, height, true)
  header.setUint16(26, 1, true)
  header.setUint16(28, 24, true)
  header.setUint32(34, stride * height, true)
  for (let y = 0; y < height; y++) {
    // Rows go from bottom to top, in blue, green and red.
    let target = BMP_HEADER + stride * (height - 1 - y)
    for (let source = y * width * 4; source < (y + 1) * width * 4; source += 4) {
      bytes[target++] = data[source + 2]!
      bytes[target++] = data[source + 1]!
      bytes[target++] = data[source]!
    }
  }
  return new Blob([bytes], { type: 'image/bmp' })
}
