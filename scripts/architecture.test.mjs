import assert from 'node:assert/strict'
import { test } from 'node:test'
import { violations } from './architecture.mjs'

test('English fallback data belongs to its own screen and stays outside the API', () => {
  const check = (file, source) => [...violations(new Map([[file, `import en from '${source}' with { type: 'json' }`]]))]
  assert.deepEqual(check('apps/tv/player/strings.ts', './en.json'), [])
  assert.equal(check('apps/tv/player/strings.ts', '../account/en.json').length, 2)
  assert.equal(check('apps/tv/api/session.ts', './en.json').length, 1)
  assert.equal(check('apps/tv/player/strings.ts', './other.json').length, 1)
})

test('200 physical lines include comments and blanks, with or without a final newline', () => {
  for (const file of ['packages/testing/a.ts', 'apps/tv/a.tsx', 'apps/tv/a.css',
    'scripts/build.js', 'scripts/browser/a.test.mjs']) {
    const full = '/* comment */\r\n\r\n'.repeat(100)
    const check = text => [...violations(new Map([[file, text]]))]
    assert.deepEqual(check(full), [])
    assert.deepEqual(check(`${full}\n`), [`${file}: 201 physical lines (maximum 200)`])
    assert.deepEqual(check(`${full}/* end */`), [`${file}: 201 physical lines (maximum 200)`])
  }
})

test('report the closed runtime path through side effects, re-exports and mixed imports', () => {
  const files = new Map([
    ['apps/tv/main.tsx', `import './a.ts'`],
    ['apps/tv/a.ts', `export * from './ui/b.tsx'`],
    ['apps/tv/ui/b.tsx', `import { type Card, show } from '../c.ts'`],
    ['apps/tv/c.ts', `import './a.ts'`],
  ])
  assert.deepEqual([...violations(files)], [
    'apps/tv/a.ts: private screen dependency: ui/b.tsx',
    'runtime cycle: apps/tv/a.ts -> apps/tv/ui/b.tsx -> apps/tv/c.ts -> apps/tv/a.ts',
  ])
})

test('party can use shared controls but cannot start solo sessions through imports or re-exports', () => {
  const files = new Map([['apps/tv/party/Live.tsx', `
    import '../player/shared.ts'
    import type { Selection } from '../player/session.ts'
    export * from '../player/session.ts'
    import '../player/../player/stream.ts'
    import type { SharedMedia } from '../api/playback.ts'
    import { playback } from '../api/playback.ts'
    export { progress } from '../api/progress.ts'
    export { progressWriter } from '../api/progressWriter.ts'
  `]])
  assert.deepEqual([...violations(files)], [
    'apps/tv/party/Live.tsx: private screen dependency: player/session.ts',
    'apps/tv/party/Live.tsx: private screen dependency: player/stream.ts',
    'apps/tv/party/Live.tsx: solo playback dependency: api/playback.ts',
    'apps/tv/party/Live.tsx: solo playback dependency: api/progress.ts',
    'apps/tv/party/Live.tsx: solo playback dependency: api/progressWriter.ts',
  ])
})

test('reject self-imports and cycles in scripts and shared modules', () => {
  const files = new Map([
    ['scripts/check.mjs', `import './check.mjs'`],
    ['packages/home/index.ts', `export { type T, b } from './b.ts'`],
    ['packages/home/b.ts', `import * as home from './index.ts'`],
    ['packages/home/b.test.ts', `import './index.ts'; test('b', () => {})`],
  ])
  assert.deepEqual([...violations(files)], [
    'runtime cycle: scripts/check.mjs -> scripts/check.mjs',
    'runtime cycle: packages/home/index.ts -> packages/home/b.ts -> packages/home/index.ts',
  ])
})

test('shared dependencies and type-only back references do not form runtime cycles', () => {
  const files = new Map([
    ['apps/tv/main.ts', `import './a.ts'; import './b.ts'`],
    ['apps/tv/a.ts', `import './b.ts'`],
    ['apps/tv/b.ts', `
      import type { A } from './a.ts'
      import { type B } from './a.ts'
      export type * from './main.ts'
      export { type C } from './main.ts'
    `],
  ])
  assert.deepEqual([...violations(files)], [])
})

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
