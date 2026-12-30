import assert from 'node:assert/strict'
import { test } from 'node:test'
import { preferred } from './index.ts'
import { defaults, track } from '../testing/captions.ts'

void test('foreign audio needs a known language mismatch', () => {
  const settings = defaults({ mode: 'foreign_audio' })
  assert.equal(preferred([track()], settings), -1)
  assert.equal(preferred([track()], settings, 'ENG'), -1)
  assert.equal(preferred([track()], settings, 'deu'), 0)
  assert.equal(preferred([track()], { ...settings, language: '' }, 'deu'), -1)
  assert.equal(preferred([track()], defaults({ mode: 'off' })), -1)
})

void test('unknown, mixed and silent streams do not establish foreign audio', () => {
  const settings = defaults({ mode: 'foreign_audio' })
  for (const audio of ['und', ' MUL ', 'zxx', 'unknown', ' ', 'en--US', 'ENG_us', ' English ']) {
    assert.equal(preferred([track()], settings, audio), -1, audio)
  }
  assert.equal(preferred([track()], { ...settings, language: 'und' }, 'eng'), -1)
})

void test('regional tags and alternate ISO spellings match the viewer language', () => {
  for (const [language, tag] of [['pt', ' POR_BR '], ['ces', 'cze'], ['tr', 'tur'], ['el', 'gre'], ['fa', 'fas']] as const) {
    const tracks = [track({ is_default: true }), track({ language: tag })]
    assert.equal(preferred(tracks, defaults({ language })), 1)
    assert.equal(preferred(tracks, defaults({ language, mode: 'foreign_audio' }), tag), -1)
  }
})

void test('preserve original indexes, skip bitmap tracks and prefer forced within language', () => {
  const tracks = [track({ servable: false, forced: true }), track(), track({ forced: true })]
  assert.equal(preferred(tracks, defaults()), 1)
  assert.equal(preferred(tracks, defaults({ forced: true })), 2)
  assert.equal(preferred([track({ servable: false })], defaults()), -1)
})

void test('fall back to default, then first available track', () => {
  const settings = defaults({ language: 'fr' })
  assert.equal(preferred([track({ language: null }), track({ is_default: true })], settings), 1)
  assert.equal(preferred([track()], settings), 0)
})
