import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inventory, mappings, record, score } from './coverage-lines.mjs'

test('unloaded TSX contributes zero and erased types contribute no lines', () => {
  const lazy = inventory('Lazy.tsx', 'type Id = string\nexport const Lazy = () => <button />')
  assert.deepEqual([...lazy], [[1, false]])
  const files = new Map([['Lazy.tsx', lazy], ['main.ts', new Map([[0, true]])]])
  assert.match(score(files, 50), /1\/2/)
  assert.throws(() => score(files, 95), /50.00%/)
  assert.throws(() => score(new Map(), 95))
})

test('nested V8 misses override parent hits, while reloads union hits by source line', () => {
  const lines = inventory('main.ts', 'start()\nstop()')
  const points = []
  mappings('a😀b', { version: 3, sources: ['main.ts'], names: [], mappings: 'AAAA,GACA' },
    (_, line, offset) => points.push([offset, lines, line]))
  const bundle = { points, length: 4 }
  const outer = { startOffset: 0, endOffset: 4, count: 1 }
  record(bundle, [{ ...outer, startOffset: 3, count: 0 }, outer])
  assert.deepEqual([...lines.values()], [true, false])
  record(bundle, [outer, { ...outer, endOffset: 3, count: 0 }])
  assert.deepEqual([...lines.values()], [true, true])
})
