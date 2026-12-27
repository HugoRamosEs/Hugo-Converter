import assert from 'node:assert/strict'
import { test } from 'node:test'
import { preferredLocale } from '../src/i18n/locales.ts'
import { fill, plural } from '../src/i18n/text.ts'

test('picks the language the visitor prefers', () => {
  assert.equal(preferredLocale('es-ES,es;q=0.9,en;q=0.8'), 'es')
  assert.equal(preferredLocale('fr-FR,en;q=0.5,es;q=0.7'), 'es')
  assert.equal(preferredLocale('ca-ES,ca;q=0.9,en;q=0.8'), 'es')
  assert.deepEqual(['gl', 'eu-ES', 'en-GB,es;q=0.5'].map(preferredLocale), ['es', 'es', 'en'])
  assert.equal(preferredLocale('de'), 'en')
  assert.equal(preferredLocale(null), 'en')
})

test('fills templates and picks plurals', () => {
  assert.equal(fill('{a} of {b}', { a: 1, b: 2 }), '1 of 2')
  const forms = { one: '{count} track', other: '{count} tracks' }
  assert.equal(plural(forms, 1), '1 track')
  assert.equal(plural(forms, 0), '0 tracks')
})
