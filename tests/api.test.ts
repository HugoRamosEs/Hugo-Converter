import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'
import { getBytes } from '../src/features/converter/lib/api.ts'

afterEach(() => mock.restoreAll())

/** Sends the bytes and then breaks the connection. */
const broken = (bytes: number[]) =>
  new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(Uint8Array.from(bytes))
        setTimeout(() => controller.error(new Error('connection lost')), 10)
      },
    }),
  )

test('continues from the last byte after a dropped connection', async () => {
  const offsets: number[] = []
  const answers = [broken([1, 2, 3]), new Response(Uint8Array.from([4, 5]))]
  mock.method(globalThis, 'fetch', async () => answers.shift()!)
  let counted = 0
  const bytes = await getBytes(
    (offset) => {
      offsets.push(offset)
      return 'https://example.com'
    },
    (count) => (counted += count),
  )
  assert.deepEqual([...bytes], [1, 2, 3, 4, 5])
  assert.deepEqual(offsets, [0, 3])
  assert.equal(counted, 5)
})

test('starts over when the link cannot continue', async () => {
  const answers = [broken([1, 2]), new Response(Uint8Array.from([1, 2, 3]))]
  mock.method(globalThis, 'fetch', async () => answers.shift()!)
  let counted = 0
  const bytes = await getBytes('https://example.com', (count) => (counted += count))
  assert.deepEqual([...bytes], [1, 2, 3])
  assert.equal(counted, 3)
})
