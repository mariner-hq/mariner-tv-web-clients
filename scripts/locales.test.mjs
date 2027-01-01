import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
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
  const english = {}
  for (const file of globSync('apps/tv/**/en.json')) {
    for (const [scope, labels] of Object.entries(JSON.parse(readFileSync(file)))) {
      english[scope] = { ...english[scope], ...labels }
    }
  }
  const expected = shape(english)
  for (const code of ['es', 'de', 'pt', 'ar', 'fr']) assert.deepEqual(pack(code), expected, code)
})
