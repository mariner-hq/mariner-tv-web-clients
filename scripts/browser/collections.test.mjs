import assert from 'node:assert/strict'
import { test } from 'node:test'
import { collectionScreen } from './collections.mjs'

await test('remote creates a named collection and renames it from the saved details', async t => {
  const { page, writes, press } = await collectionScreen(t)
  await press('Collections')
  await press('New collection')
  const input = page.getByLabel('Collection name')
  await page.locator('input:focus').waitFor()
  await input.fill('   ')
  await page.keyboard.press('Enter')
  await page.getByText('Enter a collection name.').waitFor()
  assert.deepEqual(writes, [])
  await input.fill('  Family  ')
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.locator(':focus').innerText(), 'Save')
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { name: 'Family' }).waitFor()
  await press('Edit collection')
  assert.equal(await input.inputValue(), 'Family')
  await input.fill('Family night')
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { name: 'Family night' }).waitFor()
  assert.deepEqual(writes, [['POST', { name: 'Family' }], ['PUT', { name: 'Family night' }]])
})

for (const series of [false, true]) {
  const title = series ? 'Harbour' : 'The Crossing'
  await test(`remote adds ${title} to an existing collection using the correct membership type`, async t => {
    const { page, writes, press } = await collectionScreen(t, { series })
    const card = page.locator('.tile').filter({ hasText: title })
    await card.click()
    await press('Add to collection')
    await page.getByText('Already added · Open').waitFor()
    await page.keyboard.press('ArrowDown')
    assert.equal(await page.locator(':focus').innerText(), 'Weekend')
    await page.keyboard.press('Enter')
    await page.getByRole('heading', { name: 'Weekend' }).waitFor()
    await card.waitFor()
    assert.deepEqual(writes, [['POST', series ? { show_id: 'tv' } : { media_item_id: 'm' }]])
  })
}

await test('partial success retries only the membership write', async t => {
  const { page, writes, press } = await collectionScreen(t, { failAdd: true })
  await page.locator('.tile').filter({ hasText: 'The Crossing' }).click()
  await press('Add to collection')
  await page.getByLabel('Collection name').fill('Voyages')
  await press('Create and add')
  await page.getByRole('alert').filter({ hasText: 'Collection created.' }).waitFor()
  assert.equal(await page.locator(':focus').innerText(), 'Try again')
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { name: 'Voyages' }).waitFor()
  assert.deepEqual(writes, [
    ['POST', { name: 'Voyages' }], ['POST', { media_item_id: 'm' }], ['POST', { media_item_id: 'm' }],
  ])
})
