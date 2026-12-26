import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileName, formatBytes, formatDuration, parseClock, safeName } from '../src/lib/format.ts'

test('formats and parses durations', () => {
  assert.equal(formatDuration(226), '3:46')
  assert.equal(formatDuration(3723), '1:02:03')
  assert.equal(parseClock('3:46'), 226)
  assert.equal(parseClock('1:02:03'), 3723)
  assert.equal(parseClock('EN DIRECTO'), 0)
})

test('formats sizes for each language', () => {
  assert.equal(formatBytes(0, 'es'), '0 B')
  assert.equal(formatBytes(5 * 1024 ** 2 + 512 * 1024, 'es'), '5,5 MB')
  assert.equal(formatBytes(5 * 1024 ** 2 + 512 * 1024, 'en'), '5.5 MB')
  assert.equal(formatBytes(300 * 1024 ** 2, 'es'), '300 MB')
})

test('builds safe file names and keeps accents', () => {
  assert.equal(safeName('¿Qué? AC/DC: "En vivo"...'), '¿Qué AC DC En vivo')
  assert.equal(safeName('???'), 'download')
  assert.equal(fileName({ title: 'Canción', artist: 'Rosalía' }, 'mp3'), 'Rosalía - Canción.mp3')
  assert.equal(fileName({ title: 'Rosalía - Canción', artist: 'ROSALÍA' }, 'mp3'), 'Rosalía - Canción.mp3')
})
