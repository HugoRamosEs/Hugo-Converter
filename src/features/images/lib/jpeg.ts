/** Values in a block of 8 × 8 pixels, from the coarsest detail to the finest. */
const BLOCK = 64
const MAX_LENGTH = 16
/** Longest run of empty blocks that one code can hold. */
const MAX_EMPTY = 0x7fff

const MARKER = { SOF0: 0xc0, SOF1: 0xc1, DHT: 0xc4, SOI: 0xd8, EOI: 0xd9, SOS: 0xda, DRI: 0xdd, SOF2: 0xc2, DQT: 0xdb, COM: 0xfe, APP0: 0xe0, APP15: 0xef }

interface Component {
  id: number
  across: number
  down: number
  /** Blocks in each row and column, with the ones that only fill the last group. */
  stride: number
  /** Blocks that belong to the picture. */
  columns: number
  rows: number
  values: Int16Array
  dc: number
  ac: number
}

interface Frame {
  components: Component[]
  /** Groups of blocks in each row and column. */
  across: number
  down: number
}

/** Looks up a code by its first 16 bits: the value, and its length in the high byte. */
type Codes = Uint16Array

const read16 = (data: Uint8Array, at: number): number => (data[at]! << 8) | data[at + 1]!

function readCodes(data: Uint8Array, start: number, end: number, tables: Codes[]): void {
  let at = start
  while (at < end) {
    const place = data[at]!
    const lengths = data.subarray(at + 1, at + 1 + MAX_LENGTH)
    const codes: Codes = new Uint16Array(1 << MAX_LENGTH)
    let next = 0
    at += 1 + MAX_LENGTH
    for (const [index, count] of lengths.entries()) {
      const width = 1 << (MAX_LENGTH - 1 - index)
      for (let item = 0; item < count; item++, next += width) codes.fill(((index + 1) << 8) | data[at++]!, next, next + width)
    }
    tables[place] = codes
  }
}

function readFrame(data: Uint8Array, at: number): Frame | undefined {
  const [bits, height, width, count] = [data[at]!, read16(data, at + 1), read16(data, at + 3), data[at + 5]!]
  if (bits !== 8 || !height || !width || (count !== 1 && count !== 3)) return undefined
  const parts = Array.from({ length: count }, (_, index) => {
    const from = at + 6 + index * 3
    return { id: data[from]!, across: data[from + 1]! >> 4, down: data[from + 1]! & 15 }
  })
  const [wide, tall] = [Math.max(...parts.map(({ across }) => across)), Math.max(...parts.map(({ down }) => down))]
  const [across, down] = [Math.ceil(width / (8 * wide)), Math.ceil(height / (8 * tall))]
  const components = parts.map((part): Component => {
    const stride = across * part.across
    return {
      ...part,
      stride,
      columns: Math.ceil((width * part.across) / wide / 8),
      rows: Math.ceil((height * part.down) / tall / 8),
      values: new Int16Array(stride * down * part.down * BLOCK),
      dc: 0,
      ac: 0,
    }
  })
  return { components, across, down }
}

/** Reads the picture data bit by bit. */
class BitReader {
  readonly #data: Uint8Array
  at: number
  #bits = 0
  #count = 0

  constructor(data: Uint8Array, at: number) {
    this.#data = data
    this.at = at
  }

  #fill(): void {
    while (this.#count <= 16) {
      let byte = this.#data[this.at] ?? 0
      if (byte === 0xff && this.#data[this.at + 1] !== 0) byte = 0
      else this.at += byte === 0xff ? 2 : 1
      this.#bits = (this.#bits << 8) | byte
      this.#count += 8
    }
  }

  code(codes: Codes): number {
    this.#fill()
    const found = codes[(this.#bits >>> (this.#count - 16)) & 0xffff]!
    if (!found) throw new RangeError('unknown code')
    this.#count -= found >> 8
    return found & 0xff
  }

  value(size: number): number {
    if (!size) return 0
    this.#fill()
    this.#count -= size
    const bits = (this.#bits >>> this.#count) & ((1 << size) - 1)
    return bits < 1 << (size - 1) ? bits - (1 << size) + 1 : bits
  }

  /** Skips the mark that some cameras write every few groups. */
  restart(): void {
    this.#bits = 0
    this.#count = 0
    while (this.at < this.#data.length && !(this.#data[this.at] === 0xff && (this.#data[this.at + 1]! & 0xf8) === 0xd0)) this.at++
    this.at += 2
  }
}

/** Calls `visit` with each block of the picture, in the order of the file. */
function walkGroups({ components, across, down }: Frame, visit: (component: Component, start: number, index: number) => void, onGroup?: (group: number) => void): void {
  for (let group = 0; group < across * down; group++) {
    onGroup?.(group)
    const [column, row] = [group % across, Math.floor(group / across)]
    components.forEach((component, index) => {
      for (let block = 0; block < component.across * component.down; block++) {
        const x = column * component.across + (block % component.across)
        const y = row * component.down + Math.floor(block / component.across)
        visit(component, (y * component.stride + x) * BLOCK, index)
      }
    })
  }
}

function readValues(data: Uint8Array, at: number, frame: Frame, tables: Codes[], interval: number): number {
  const reader = new BitReader(data, at)
  const last = frame.components.map(() => 0)
  const readBlock = ({ values, dc, ac }: Component, start: number, index: number) => {
    last[index]! += reader.value(reader.code(tables[dc]!))
    values[start] = last[index]!
    for (let position = 1; position < BLOCK; position++) {
      const code = reader.code(tables[ac]!)
      if (code === 0) break
      position += code >> 4
      if (code !== 0xf0) values[start + position] = reader.value(code & 15)
    }
  }
  walkGroups(frame, readBlock, (group) => {
    if (!interval || !group || group % interval) return
    reader.restart()
    last.fill(0)
  })
  // The next marker comes after the last bits.
  let end = reader.at
  while (end < data.length && !(data[end] === 0xff && data[end + 1]! >= 0xc0)) end++
  return end
}

/** Part of the detail of a picture. Files with several parts take less room. */
interface Scan {
  components: Component[]
  from: number
  to: number
}

/** A code followed by loose bits. They are kept apart until the best codes are known. */
class Tokens {
  codes = new Uint8Array(1 << 16)
  bits = new Uint16Array(1 << 16)
  sizes = new Uint8Array(1 << 16)
  readonly counts = new Uint32Array(257)
  length = 0

  add(code: number, bits: number, size: number): void {
    if (this.length === this.codes.length) this.#grow()
    this.codes[this.length] = code
    this.bits[this.length] = bits
    this.sizes[this.length++] = size
    this.counts[code]!++
  }

  #grow(): void {
    const { codes, bits, sizes } = this
    this.codes = new Uint8Array(codes.length * 2)
    this.bits = new Uint16Array(codes.length * 2)
    this.sizes = new Uint8Array(codes.length * 2)
    this.codes.set(codes)
    this.bits.set(bits)
    this.sizes.set(sizes)
  }
}

const sizeOf = (value: number): number => 32 - Math.clz32(Math.abs(value))
/** Negative numbers are written with their bits turned over. */
const bitsOf = (value: number, size: number): number => (value < 0 ? value + (1 << size) - 1 : value)

function tokensOfFirst(frame: Frame): Tokens {
  const tokens = new Tokens()
  const last = frame.components.map(() => 0)
  walkGroups(frame, ({ values }, start, index) => {
    const difference = values[start]! - last[index]!
    last[index] = values[start]!
    const size = sizeOf(difference)
    tokens.add(size, bitsOf(difference, size), size)
  })
  return tokens
}

function tokensOfRest({ components: [component], from, to }: Scan): Tokens {
  const { values, stride, columns, rows } = component!
  const tokens = new Tokens()
  let empty = 0
  const flush = () => {
    if (!empty) return
    const size = sizeOf(empty) - 1
    tokens.add(size << 4, empty - (1 << size), size)
    empty = 0
  }
  for (let block = 0; block < columns * rows; block++) {
    const start = (Math.floor(block / columns) * stride + (block % columns)) * BLOCK
    let zeros = 0
    for (let position = from; position <= to; position++) {
      const value = values[start + position]!
      if (!value) {
        zeros++
        continue
      }
      flush()
      for (; zeros > 15; zeros -= 16) tokens.add(0xf0, 0, 0)
      const size = sizeOf(value)
      tokens.add((zeros << 4) | size, bitsOf(value, size), size)
      zeros = 0
    }
    if (zeros && ++empty === MAX_EMPTY) flush()
  }
  flush()
  return tokens
}

/** Length of the best code for each value, following the method of the JPEG standard. */
function lengthsOf(counts: Uint32Array): number[] {
  const weights = Array.from(counts)
  // One extra value, so no code is made only of ones.
  weights[256] = 1
  const lengths = weights.map(() => 0)
  const groups = weights.flatMap((weight, value) => (weight ? [{ weight, values: [value] }] : []))
  while (groups.length > 1) {
    groups.sort((a, b) => b.weight - a.weight || a.values[0]! - b.values[0]!)
    const [first, second] = [groups.pop()!, groups.pop()!]
    const values = [...first.values, ...second.values]
    for (const value of values) lengths[value]!++
    groups.push({ weight: first.weight + second.weight, values })
  }
  return lengths
}

interface BestCodes {
  /** Number of codes of each length. */
  amounts: number[]
  /** Values, from the shortest code to the longest. */
  values: number[]
  code: Uint16Array
  size: Uint8Array
}

function bestCodes(counts: Uint32Array): BestCodes {
  const lengths = lengthsOf(counts)
  const amounts = Array.from({ length: 64 }, (_, index) => lengths.filter((length) => length === index + 1).length)
  // Codes have 16 bits at most, so the longest ones hang from a shorter one.
  for (let index = 63; index >= MAX_LENGTH; index--) {
    while (amounts[index]!) {
      let shorter = index - 2
      while (!amounts[shorter]) shorter--
      amounts[index]! -= 2
      amounts[index - 1]!++
      amounts[shorter + 1]! += 2
      amounts[shorter]!--
    }
  }
  amounts[amounts.findLastIndex((amount) => amount > 0)]!--
  const values = lengths
    .map((length, value) => ({ length, value }))
    .filter(({ length, value }) => length && value < 256)
    .sort((a, b) => a.length - b.length || a.value - b.value)
    .map(({ value }) => value)
  const [code, size] = [new Uint16Array(256), new Uint8Array(256)]
  let next = 0
  let used = 0
  for (let index = 0; index < MAX_LENGTH; index++, next <<= 1) {
    for (let item = 0; item < amounts[index]!; item++) {
      const value = values[used++]!
      code[value] = next++
      size[value] = index + 1
    }
  }
  return { amounts: amounts.slice(0, MAX_LENGTH), values, code, size }
}

function writeBits({ codes, bits, sizes, length }: Tokens, { code, size }: BestCodes): Uint8Array {
  let total = 0
  for (let index = 0; index < length; index++) total += size[codes[index]!]! + sizes[index]!
  // Every byte of ones is followed by an empty one.
  const output = new Uint8Array((total >> 3) * 2 + 4)
  let at = 0
  let pending = 0
  let count = 0
  const put = (value: number, width: number) => {
    pending = (pending << width) | value
    count += width
    while (count >= 8) {
      count -= 8
      const byte = (pending >>> count) & 0xff
      output[at++] = byte
      if (byte === 0xff) output[at++] = 0
    }
  }
  for (let index = 0; index < length; index++) {
    put(code[codes[index]!]!, size[codes[index]!]!)
    if (sizes[index]) put(bits[index]!, sizes[index]!)
  }
  if (count) put((1 << (8 - count)) - 1, 8 - count)
  return output.subarray(0, at)
}

const segment = (marker: number, content: number[]): Uint8Array => Uint8Array.from([0xff, marker, (content.length + 2) >> 8, (content.length + 2) & 0xff, ...content])

function writeScan(frame: Frame, scan: Scan): Uint8Array[] {
  const first = scan.from === 0
  const tokens = first ? tokensOfFirst(frame) : tokensOfRest(scan)
  const best = bestCodes(tokens.counts)
  return [
    segment(MARKER.DHT, [first ? 0 : 0x10, ...best.amounts, ...best.values]),
    segment(MARKER.SOS, [scan.components.length, ...scan.components.flatMap(({ id }) => [id, 0]), scan.from, scan.to, 0]),
    writeBits(tokens, best),
  ]
}

/** Everything of the file but its picture data, and that data once read. */
interface Picture {
  kept: Uint8Array[]
  frame: Frame
}

/** Reads the picture data that starts at `at`. It must be the last thing in the file. */
function readPicture(data: Uint8Array, at: number, { kept, frame }: Partial<Picture> & { kept: Uint8Array[] }, tables: Codes[], interval: number): Picture | undefined {
  if (!frame || data[at + 4] !== frame.components.length) return undefined
  frame.components.forEach((component, index) => {
    const place = data[at + 6 + index * 2]!
    component.dc = place >> 4
    component.ac = 0x10 | (place & 15)
  })
  const end = readValues(data, at + 2 + read16(data, at + 2), frame, tables, interval)
  // Phones may add a second picture at the end, and other parts of the file point to its place.
  return data[end + 1] === MARKER.EOI && end + 2 === data.length ? { kept, frame } : undefined
}

function readFile(data: Uint8Array): Picture | undefined {
  if (read16(data, 0) !== 0xff00 + MARKER.SOI) return undefined
  const kept = [data.subarray(0, 2)]
  const tables: Codes[] = []
  let frame: Frame | undefined
  let interval = 0
  for (let at = 2; at < data.length; ) {
    const marker = data[at + 1]!
    const end = at + 2 + read16(data, at + 2)
    if (data[at] !== 0xff) return undefined
    switch (marker) {
      case MARKER.SOS:
        return readPicture(data, at, { kept, frame }, tables, interval)
      case MARKER.DHT:
        readCodes(data, at + 4, end, tables)
        break
      case MARKER.DRI:
        interval = read16(data, at + 4)
        break
      case MARKER.SOF0:
      case MARKER.SOF1:
        frame = readFrame(data, at + 4)
        kept.push(Uint8Array.from([0xff, MARKER.SOF2]), data.subarray(at + 2, end))
        break
      default:
        if (!isExtra(marker)) return undefined
        kept.push(data.subarray(at, end))
    }
    at = end
  }
  return undefined
}

/** Colours, comments, camera data and the tables of each colour. */
const isExtra = (marker: number): boolean => marker === MARKER.DQT || marker === MARKER.COM || (marker >= MARKER.APP0 && marker <= MARKER.APP15)

/**
 * Writes a JPG again with better codes. Its pixels stay exactly the same, and so do its colours and its data.
 * Returns undefined when it cannot do better, because the file already has good codes or is damaged.
 */
export function repackJpeg(data: Uint8Array): Uint8Array<ArrayBuffer> | undefined {
  let picture: Picture | undefined
  try {
    picture = readFile(data)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
  }
  if (!picture) return undefined

  const { frame, kept } = picture
  const { components } = frame
  const [light, ...colours] = components as [Component, ...Component[]]
  const scans: Scan[] = [
    { components, from: 0, to: 0 },
    { components: [light], from: 1, to: 5 },
    ...colours.map((component) => ({ components: [component], from: 1, to: 63 })),
    { components: [light], from: 6, to: 63 },
  ]
  const parts = [...kept, ...scans.flatMap((scan) => writeScan(frame, scan)), Uint8Array.from([0xff, MARKER.EOI])]
  const result = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0))
  let written = 0
  for (const part of parts) {
    result.set(part, written)
    written += part.length
  }
  return result
}
