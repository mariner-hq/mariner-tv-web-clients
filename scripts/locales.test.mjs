import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

function shape(value) {
  if (Array.isArray(value)) return value.map(shape)
  if (typeof value === 'string') {
    assert.ok(value.trim())
    return 'string'
  }
  assert.equal(typeof value, 'object')
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, shape(child)]))
}

test('all TV translation packs cover the same labels and ordered choices', () => {
  const pack = code => shape(JSON.parse(readFileSync(`apps/tv/locales/${code}.json`)))
  const expected = pack('es')
  for (const code of ['de', 'pt', 'ar', 'fr']) assert.deepEqual(pack(code), expected, code)
})
