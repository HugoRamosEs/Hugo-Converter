import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import decodeJpeg, { init as startDecoder } from '@jsquash/jpeg/decode.js'
import encodeJpeg, { init as startEncoder } from '@jsquash/jpeg/encode.js'
import { encodeBmp, encodeIco } from '../src/features/images/lib/containers.ts'
import { centredCrop, dragCrop, editedSize, flip, isEdited, NO_EDITS, turn, type Rect } from '../src/features/images/lib/edits.ts'
import { repackJpeg } from '../src/features/images/lib/jpeg.ts'
import { cutOut, MASK_SIDE } from '../src/features/images/lib/matte.ts'
import { DEFAULT_SETTINGS, iconSizes, outputName, targetSize } from '../src/features/images/lib/output.ts'
import { ownFormat, suggestedFormat } from '../src/features/images/lib/readable.ts'

const SIZE = { width: 400, height: 200 }

function assertRect(actual: Rect, expected: Rect): void {
  for (const key of ['x', 'y', 'width', 'height'] as const) assert.ok(Math.abs(actual[key] - expected[key]) < 1e-9, `${key}: ${actual[key]} is not ${expected[key]}`)
}

test('four turns, or two mirrors, leave a picture as it was', () => {
  const edits = { ...NO_EDITS, crop: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 } }
  const turned = turn(turn(turn(turn(edits, 1), 1), 1), 1)
  assertRect(turned.crop, edits.crop)
  assert.equal(turned.quarter % 4, 0)
  assertRect(flip(flip(edits, 'x'), 'x').crop, edits.crop)
  assert.equal(isEdited(NO_EDITS), false)
  assert.equal(isEdited(flip(NO_EDITS, 'y')), true)
})

test('measures a picture after its edits', () => {
  assert.deepEqual(editedSize(turn(NO_EDITS, 1), SIZE), { width: 200, height: 400 })
  assert.deepEqual(editedSize({ ...NO_EDITS, crop: { x: 0, y: 0, width: 0.5, height: 0.25 } }, SIZE), { width: 200, height: 50 })
  const tilted = editedSize({ ...NO_EDITS, tilt: 10 }, SIZE)
  assert.ok(tilted.width < SIZE.width && tilted.height < SIZE.height)
})

test('the crop never leaves the picture and keeps its proportion', () => {
  assertRect(dragCrop(centredCrop(0.5), 'move', 5, 5), { x: 0.5, y: 0, width: 0.5, height: 1 })
  const crop = dragCrop({ x: 0.5, y: 0.5, width: 0.2, height: 0.1 }, 'se', 0.9, 0.9, 2)
  assertRect(crop, { x: 0.5, y: 0.5, width: 0.5, height: 0.25 })
})

test('finds the size that was asked for', () => {
  assert.deepEqual(targetSize(SIZE, DEFAULT_SETTINGS), SIZE)
  assert.deepEqual(targetSize(SIZE, { ...DEFAULT_SETTINGS, resize: 'percent', percent: 150 }), { width: 600, height: 300 })
  assert.deepEqual(targetSize(SIZE, { ...DEFAULT_SETTINGS, resize: 'pixels', height: 50 }), { width: 100, height: 50 })
  assert.deepEqual(targetSize(SIZE, { ...DEFAULT_SETTINGS, resize: 'pixels', width: 10, height: 50 }), { width: 10, height: 50 })
  assert.deepEqual(iconSizes({ width: 50, height: 20 }), [16, 24, 32, 48])
  assert.deepEqual(iconSizes({ width: 8, height: 8 }), [16])
  assert.equal(outputName('photo.of.me.HEIC', 'jpg'), 'photo.of.me.jpg')
})

test('chooses a format from the file', () => {
  const file = (name: string, type = '') => new File([], name, { type })
  assert.deepEqual([file('a.jpg', 'image/jpeg'), file('a.webp', 'image/webp'), file('a.svg', 'image/svg+xml'), file('a.HEIC')].map(ownFormat), ['jpg', 'webp', 'png', 'jpg'])
  assert.deepEqual([file('a.jpg', 'image/jpeg'), file('a.png', 'image/png'), file('a.webp', 'image/webp'), file('a.HEIC')].map(suggestedFormat), ['png', 'webp', 'png', 'jpg'])
})

test('writes an icon whose entries point at each image', async () => {
  const images = [
    { size: 16, png: Uint8Array.of(1, 2, 3) },
    { size: 256, png: Uint8Array.of(4, 5) },
  ]
  const icon = Buffer.from(await encodeIco(images).arrayBuffer())
  assert.deepEqual([icon.readUInt16LE(2), icon.readUInt16LE(4)], [1, 2])
  assert.deepEqual([icon[6], icon[22]], [16, 0])
  const offset = icon.readUInt32LE(22 + 12)
  assert.deepEqual([...icon.subarray(offset, offset + icon.readUInt32LE(22 + 8))], [4, 5])
})

test('writes the rows of a bitmap from bottom to top', async () => {
  const data = Uint8ClampedArray.of(255, 0, 0, 255, 0, 0, 255, 255)
  const bitmap = Buffer.from(await encodeBmp({ data, width: 1, height: 2 }).arrayBuffer())
  assert.equal(bitmap.toString('latin1', 0, 2), 'BM')
  assert.equal(bitmap.length, 54 + 2 * 4)
  assert.deepEqual([...bitmap.subarray(54, 57), ...bitmap.subarray(58, 61)], [255, 0, 0, 0, 0, 255])
})

test('removes the background and its colour from the edges', () => {
  // Red on the left and blue on the right, with a mask that is unsure in the middle.
  const paint = (side: number) => {
    const data = new Uint8ClampedArray(side * side * 4)
    for (let index = 0; index < side * side; index++) data.set(index % side < side / 2 ? [255, 0, 0, 255] : [0, 0, 255, 255], index * 4)
    return { data, width: side, height: side }
  }
  const mask = Uint8Array.from({ length: MASK_SIDE ** 2 }, (_, index) => (index % MASK_SIDE < MASK_SIDE / 2 ? 255 : 0))
  const picture = paint(64)
  cutOut(picture, paint(MASK_SIDE), mask)
  const pixel = (x: number) => [...picture.data.subarray((32 * 64 + x) * 4, (32 * 64 + x) * 4 + 4)]
  assert.deepEqual(pixel(4), [255, 0, 0, 255])
  assert.equal(pixel(60)[3], 0)
})

test('packs a JPG in less space without changing a pixel', async () => {
  const codec = async (name: string) => WebAssembly.compile(await readFile(new URL(`../node_modules/@jsquash/jpeg/codec/${name}.wasm`, import.meta.url)))
  await Promise.all([startEncoder(await codec('enc/mozjpeg_enc')), startDecoder(await codec('dec/mozjpeg_dec'))])
  const [width, height] = [67, 43]
  const data = Uint8ClampedArray.from({ length: width * height * 4 }, (_, index) => (index % 4 === 3 ? 255 : (index * index) % 251))
  const image = { data, width, height, colorSpace: 'srgb' } as ImageData
  const baseline = { baseline: true, progressive: false, optimize_coding: false, auto_subsample: false }
  for (const chroma_subsample of [1, 2]) {
    const file = new Uint8Array(await encodeJpeg(image, { ...baseline, chroma_subsample }))
    const packed = repackJpeg(file)!
    assert.ok(packed.length < file.length)
    assert.deepEqual((await decodeJpeg(packed.buffer)).data, (await decodeJpeg(file.buffer)).data)
    assert.equal(repackJpeg(packed), undefined)
    assert.equal(repackJpeg(file.subarray(0, file.length / 2)), undefined)
    assert.equal(repackJpeg(Uint8Array.from([...file, 0xff, 0xd8])), undefined)
  }
})
