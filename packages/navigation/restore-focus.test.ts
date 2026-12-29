import assert from 'node:assert/strict'
import { test } from 'node:test'
import { focusRow, focusTarget } from '../testing/navigation.ts'
import { restoreFocus } from './index.ts'

await test('opening Home skips empty rows', () => {
  const rows = [focusRow({ id: 'new', items: [] }), focusRow()]
  assert.deepEqual(restoreFocus(rows), focusTarget({ item: 'film' }))
})

await test('Back restores the same title in its original row after a refresh', () => {
  const rows = [focusRow({ id: 'new' }), focusRow({ items: ['other', 'film', 'episode'] })]
  assert.deepEqual(restoreFocus(rows, focusTarget()), focusTarget())
})

await test('a removed title falls back within its row', () => {
  const rows = [focusRow({ id: 'new' }), focusRow({ items: ['film'] })]
  assert.deepEqual(restoreFocus(rows, focusTarget()), focusTarget({ item: 'film' }))
})

await test('an emptied row yields to the first available card', () => {
  const rows = [focusRow({ items: [] }), focusRow({ id: 'new' })]
  assert.deepEqual(restoreFocus(rows, focusTarget()), focusTarget({ row: 'new', item: 'film' }))
})

await test('no cards leaves focus to the screen', () => {
  assert.equal(restoreFocus([focusRow({ items: [] })], focusTarget()), undefined)
})
