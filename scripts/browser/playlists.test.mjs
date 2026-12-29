import assert from 'node:assert/strict'
import { test } from 'node:test'
import { collections } from './playlists.mjs'

async function press(page, ...keys) {
  for (const key of keys) await page.keyboard.press(key)
}

const button = (page, name) => page.getByRole('button', { name, exact: true })

await test('remote creates an OR playlist, opens its results and edits the saved rules', async t => {
  const { page, writes } = await collections(t)
  await button(page, 'New smart playlist').click()
  await page.locator('input:focus').waitFor()
  await page.keyboard.type('Weekend')
  await press(page, 'ArrowDown', 'Enter', 'ArrowDown', 'Enter')
  assert.equal(await page.locator(':focus').innerText(), 'Watched')
  await press(page, 'ArrowDown', 'Enter', 'Enter', 'ArrowRight', 'ArrowRight')
  await page.keyboard.type('2000')
  await press(page, 'ArrowDown', 'ArrowDown', 'Enter')
  await page.getByText('The Crossing', { exact: true }).first().waitFor()
  const watched = { kind: 'clause', field: 'watched', operator: 'eq', value: { type: 'bool', value: false } }
  const year = { kind: 'clause', field: 'year', operator: 'gte', value: { type: 'number', value: 2000 } }
  assert.deepEqual(writes, [{
    name: 'Weekend', sorts: [], rules: { kind: 'group', conjunction: 'or', children: [watched, year] },
  }])
  await button(page, 'Edit smart playlist').click()
  assert.equal(await page.getByLabel('Playlist name').inputValue(), 'Weekend')
  await button(page, 'Match any rule').click()
  await button(page, 'At least').click()
  await button(page, 'Sort: Title A–Z').click()
  await button(page, 'Save playlist').click()
  await button(page, 'Edit smart playlist').waitFor()
  assert.deepEqual(writes[1], {
    name: 'Weekend', sorts: ['added_desc'],
    rules: { kind: 'group', conjunction: 'and', children: [watched, { ...year, operator: 'lte' }] },
  })
})

await test('incomplete rules stay local and failed saves keep the chosen genre for retry', async t => {
  const { page, writes } = await collections(t, undefined, true)
  await button(page, 'New smart playlist').click()
  await page.getByLabel('Playlist name').fill('Drama night')
  for (const name of ['Add rule', 'Watched', 'Year', 'Save playlist']) await button(page, name).click()
  await page.getByText(/complete each rule/).waitFor()
  assert.equal(writes.length, 0)
  await button(page, 'Choose genre').click()
  await button(page, 'Save playlist').click()
  await page.getByText(/Could not save/).waitFor()
  await button(page, 'Drama').waitFor()
  await page.keyboard.press('Enter')
  await button(page, 'Edit smart playlist').waitFor()
  assert.deepEqual(writes[1].rules.children, [
    { kind: 'clause', field: 'genre', operator: 'in', value: { type: 'text_list', value: ['g1'] } },
  ])
  assert.deepEqual(writes[0], writes[1])
})

await test('unsupported rules cannot be overwritten by the TV editor', async t => {
  const rules = { kind: 'clause', field: 'genre', operator: 'in', value: { type: 'text_list', value: ['g1', 'g2'] } }
  const { page, writes } = await collections(t, { id: 'p', name: 'Complex', rules, sorts: 'year_desc,title_asc' })
  await page.getByText('Complex', { exact: true }).first().click()
  await button(page, 'Edit smart playlist').click()
  await page.getByText(/playlist is unchanged/).waitFor()
  assert.equal(await button(page, 'Save playlist').count(), 0)
  await page.keyboard.press('Escape')
  await button(page, 'Edit smart playlist').waitFor()
  assert.deepEqual(writes, [])
})
