import assert from 'node:assert/strict'
import { test } from 'node:test'
import { respond } from './catalog.mjs'
import { collectionScreen } from './collections.mjs'
import { collections } from './playlists.mjs'

async function keys(page, ...sequence) {
  for (const key of sequence) await page.keyboard.press(key)
}

async function visibleFocus(page) {
  const box = await page.locator(':focus').boundingBox()
  assert.ok(box && box.y > 20 && box.y + box.height < 700)
  assert.equal(await page.evaluate(() => globalThis.document.body.scrollWidth), 1280)
}

await test('save returns to the first incomplete rule and removal keeps nearby focus', async t => {
  const { page, writes } = await collections(t)
  await page.getByRole('button', { name: 'New smart playlist' }).click()
  await page.getByLabel('Playlist name').fill('Weekend')
  await keys(page, 'ArrowDown', 'ArrowDown', 'Enter', 'Enter')
  for (let i = 0; i < 10; i++) await keys(page, 'ArrowDown', 'Enter')
  await keys(page, 'ArrowDown', 'ArrowDown', 'Enter')
  await page.getByLabel('Year').and(page.locator(':focus')).waitFor()
  await visibleFocus(page)
  assert.deepEqual(writes, [])
  await page.keyboard.type('2001')
  await keys(page, 'ArrowRight', 'Enter')
  await page.locator('[data-row=rule-1] button:first-child:focus').waitFor()
  await visibleFocus(page)
  assert.equal(await page.getByRole('alert').count(), 0)
  await keys(page, 'Escape')
  await page.getByRole('button', { name: 'New smart playlist' }).waitFor()
  assert.deepEqual(writes, [])
})

await test('Arabic title editing keeps the caret in the field until the visual edge', async t => {
  const { page } = await collections(t)
  await respond(page, 'me/preferences', { preferences: [{ key: 'interface.language', value: 'ar' }] })
  await page.reload()
  await page.getByRole('button', { name: 'المجموعات', exact: true }).click()
  await page.getByRole('button', { name: 'قائمة تشغيل ذكية جديدة' }).click()
  await page.getByLabel('اسم قائمة التشغيل').fill('الليلة')
  await keys(page, 'ArrowDown', 'ArrowDown', 'Enter', 'Enter', 'Enter', 'Enter', 'ArrowLeft')
  await page.locator('input:focus').fill('قمر')
  await keys(page, 'ArrowRight', 'ArrowLeft')
  assert.equal(await page.locator('input:focus').inputValue(), 'قمر')
  await keys(page, 'ArrowLeft')
  assert.equal(await page.locator(':focus').innerText(), 'إزالة القاعدة')
  await visibleFocus(page)
})

await test('renaming a mixed playlist preserves all comparisons and the saved multi-column sort', async t => {
  const children = [
    { kind: 'clause', field: 'genre', operator: 'not_in', value: { type: 'text_list', value: ['g1'] } },
    { kind: 'clause', field: 'title', operator: 'contains', value: { type: 'text', value: 'night' } },
    { kind: 'clause', field: 'year', operator: 'lte', value: { type: 'number', value: 2020 } },
    { kind: 'clause', field: 'watched', operator: 'eq', value: { type: 'bool', value: true } },
    { kind: 'clause', field: 'added_within_days', operator: 'eq', value: { type: 'number', value: 90 } },
  ]
  const rules = { kind: 'group', conjunction: 'or', children }
  const { page, writes } = await collections(t, { id: 'p', name: 'Mixed', rules, sorts: 'year_desc,title_asc' })
  await page.getByText('Mixed', { exact: true }).first().click()
  await page.getByRole('button', { name: 'Edit smart playlist' }).click()
  await page.getByRole('button', { name: 'Drama' }).waitFor()
  await page.getByLabel('Playlist name').fill('Mixed 2')
  for (let i = 0; i < 8; i++) await keys(page, 'ArrowDown')
  await keys(page, 'Enter')
  await page.getByRole('button', { name: 'Edit smart playlist' }).waitFor()
  assert.deepEqual(writes, [{ name: 'Mixed 2', rules, sorts: ['year_desc', 'title_asc'] }])
})

await test('long collection names leave membership and create actions reachable', async t => {
  const { page, press, writes } = await collectionScreen(t)
  const group = { item_count: 1, created_at: 1, updated_at: 1, contains_target: true }
  await respond(page, 'collections?contains_item_id=m', Array.from({ length: 10 }, (_, index) =>
    ({ ...group, id: String(index), name: `Voyages${index}${'x'.repeat(90)}` })))
  await page.locator('.tile').filter({ hasText: 'The Crossing' }).click()
  await press('Add to collection')
  await page.locator('.collection-choice:focus').waitFor()
  await visibleFocus(page)
  for (let i = 0; i < 10; i++) await keys(page, 'ArrowDown')
  await page.getByLabel('Collection name').and(page.locator(':focus')).waitFor()
  await visibleFocus(page)
  await keys(page, 'ArrowDown', 'ArrowRight', 'Enter')
  await page.getByRole('button', { name: 'Add to collection' }).waitFor()
  assert.deepEqual(writes, [])
})
