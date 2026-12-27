import assert from 'node:assert/strict'
import { test } from 'node:test'
import zlib from 'node:zlib'
import { crc32, createZip, uniqueNames } from '../src/features/converter/lib/zip.ts'

test('computes the same checksum as zlib', async () => {
  const data = Buffer.from('Hugo Converter '.repeat(1000))
  assert.equal(await crc32(new Blob([data])), zlib.crc32(data))
})

test('numbers repeated names, ignoring case', () => {
  assert.deepEqual(uniqueNames(['a.mp3', 'A.mp3', 'a.mp3', 'b.mp3']), ['a.mp3', 'A (2).mp3', 'a (3).mp3', 'b.mp3'])
})

test('writes a ZIP whose directory points at every file', async () => {
  const contents = ['uno', 'canción dos']
  const entries = await Promise.all(
    contents.map(async (text) => ({ name: `${text}.mp3`, file: new Blob([text]), crc: await crc32(new Blob([text])) })),
  )
  const zip = Buffer.from(await createZip(entries).arrayBuffer())
  const end = zip.length - 22
  assert.equal(zip.readUInt32LE(end), 0x06054b50)
  assert.equal(zip.readUInt16LE(end + 10), contents.length)

  let central = zip.readUInt32LE(end + 16)
  for (const text of contents) {
    assert.equal(zip.readUInt32LE(central), 0x02014b50)
    const size = zip.readUInt32LE(central + 24)
    const nameLength = zip.readUInt16LE(central + 28)
    const local = zip.readUInt32LE(central + 42)
    assert.equal(zip.toString('utf8', central + 46, central + 46 + nameLength), `${text}.mp3`)
    assert.equal(zip.readUInt32LE(local), 0x04034b50)
    assert.equal(zip.toString('utf8', local + 30 + nameLength, local + 30 + nameLength + size), text)
    assert.equal(zip.readUInt32LE(central + 16), zlib.crc32(text))
    central += 46 + nameLength
  }
  assert.equal(central, end)
})
