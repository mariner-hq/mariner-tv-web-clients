import assert from 'node:assert/strict'
import { test } from 'node:test'
import { releaseNotes } from './release.mjs'

const changes = '## 0.2.1 — preview\n\n[Install](docs/platforms.md)\n\n## 0.2.0 — old\nPrevious release'

test('release notes only describe the tagged preview and link to immutable documentation', () => {
  const notes = releaseNotes('0.2.1', 'v0.2.1', changes, 'example/tv')
  assert.ok(notes.includes('https://github.com/example/tv/blob/v0.2.1/docs/platforms.md'))
  assert.match(notes, /unsigned ZIP/)
  assert.match(notes, /WGT.*emulator-only/)
  assert.doesNotMatch(notes, /Previous release/)
})

test('only an Unreleased heading may precede the current preview', () => {
  const pending = `# Changelog\n\n## Unreleased\n\n### Watching\nPending feature\n\n${changes}`
  assert.equal(releaseNotes('0.2.1', 'v0.2.1', pending, 'example/tv'),
    releaseNotes('0.2.1', 'v0.2.1', changes, 'example/tv'))
  assert.throws(() => releaseNotes('0.2.1', 'v0.2.1', pending.replace('Unreleased', 'Future')))
  assert.throws(() => releaseNotes('0.2.1', 'v0.2.1', '## Unreleased\nPending feature'))
})

test('reject inconsistent tags, missing notes and unsafe version strings', () => {
  for (const tag of ['0.2.1', 'v0.2.0', 'v0.2.1/other']) {
    assert.throws(() => releaseNotes('0.2.1', tag, changes, 'example/tv'))
  }
  assert.throws(() => releaseNotes('0.2.0', 'v0.2.0', changes, 'example/tv'))
  assert.throws(() => releaseNotes('0.2.1', 'v0.2.1', '## 0.2.1 — preview\n', 'example/tv'))
  assert.throws(() => releaseNotes('../', 'v../', changes, 'example/tv'))
})
