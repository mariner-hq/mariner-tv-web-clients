import assert from 'node:assert/strict'
import { test } from 'node:test'
import { violations } from './architecture.mjs'

test('only the playback adapter can import HLS types; startup cannot bundle the engine', () => {
  const files = new Map([
    ['apps/tv/player/hls.ts', `import type Hls from 'hls.js'; import 'hls.js'`],
    ['apps/tv/main.tsx', `import type Hls from 'hls.js'`],
  ])
  assert.equal([...violations(files)].length, 2)
})

test('API modules do not import the shell or UI toolkit', () => {
  const files = new Map([['apps/tv/api/session.ts', `import 'preact'; import '../SignIn.tsx'`]])
  assert.equal([...violations(files)].length, 2)
})

test('only the transport may issue network requests', () => {
  const files = new Map([['apps/tv/card.tsx', 'window.fetch("/api/v1/home")']])
  assert.match([...violations(files)].join(), /network outside transport/)
})

test('TV presentation imports public modules and cannot bundle test factories or private files', () => {
  const files = new Map([['apps/tv/main.tsx', `
    import 'preact'
    import '../../packages/home/index.ts'
    import '../../packages/testing/home.ts'
    import '../../packages/home/video-home.ts'
  `]])
  assert.equal([...violations(files)].length, 2)
})

const cases = [
  ['navigation/index.ts', 'export const x = 1', /only re-exports/],
  ['navigation/index.ts', "export * from '../testing/navigation.ts'", /factory in production/],
  ['navigation/card.test.ts', "import './card.ts'", /public index/],
  ['navigation/card.test.ts', 'const card = () => ({})', /move named test functions/],
  ['navigation/card.test.ts', 'function card() { return {} }', /move named test functions/],
  ['navigation/card.test.ts', '', /missing test case/],
  ['navigation/card.test.ts', 'test("empty", () => {})', /test through/],
  ['navigation/index.ts', "export * from '../ui/index.ts'", /forbidden dependency/],
  ['navigation/index.ts', "export * from 'node:fs'", /unapproved dependency/],
  ['navigation/card.ts', 'export const x = 1', /missing sibling test/],
  ['navigation/utils.test.ts', '', /name the responsibility/],
  ['unknown/index.ts', '', /unregistered source/],
]

for (const [file, text, failure] of cases) {
  test(`rejects ${file}: ${failure.source}`, () => {
    const errors = [...violations(new Map([[`packages/${file}`, text]]))]
    assert.match(errors.join('\n'), failure)
  })
}

test('duplicate detection ignores formatting and comments', () => {
  const body = 'value += 1;'.repeat(16)
  const files = new Map([
    ['packages/testing/a.ts', `function one() {${body}}`],
    ['packages/testing/b.ts', `function two() { /* copy */\n${body}}`],
  ])
  assert.match([...violations(files)].join(), /duplicate body/)
})
