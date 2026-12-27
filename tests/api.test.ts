import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'
import { getBytes, getJson } from '../src/features/converter/lib/api.ts'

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

/** Answers "blocked" a number of times, with every wait between tries cut short. */
function blockedTimes(times: number) {
  const realTimeout = globalThis.setTimeout
  const waits: number[] = []
  mock.method(globalThis, 'setTimeout', (run: () => void, ms = 0) => {
    // The 20 s timer only watches for stalled downloads.
    if (ms === 20_000) return realTimeout(run, ms)
    waits.push(ms)
    return realTimeout(run, 0)
  })
  const fetch = mock.method(globalThis, 'fetch', async () =>
    fetch.mock.callCount() < times ? Response.json({ error: 'blocked' }, { status: 503 }) : Response.json([1]),
  )
  return { fetch, waits }
}

const requests = {
  getJson: (onBlocked: () => void) => getJson('/api/stream', {}, onBlocked),
  getBytes: (onBlocked: () => void) => getBytes('https://example.com', () => {}, onBlocked),
}

for (const [name, request] of Object.entries(requests)) {
  test(`${name} waits for a block to end and reports it`, async () => {
    const { fetch } = blockedTimes(6)
    let reports = 0
    await request(() => reports++)
    assert.equal(fetch.mock.callCount(), 7)
    assert.equal(reports, 6)
  })

  test(`${name} gives up on a long block`, async () => {
    const { waits } = blockedTimes(Infinity)
    await assert.rejects(request(() => {}), { code: 'blocked' })
    const total = waits.reduce((sum, ms) => sum + ms, 0)
    assert.ok(total >= 80_000 && total <= 120_000, `waited ${total} ms`)
  })
}
