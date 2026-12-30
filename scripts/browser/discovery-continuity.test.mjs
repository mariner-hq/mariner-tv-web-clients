import assert from 'node:assert/strict'
import { test } from 'node:test'
import { filmEntry, listing } from './catalog.mjs'
import { discoveryPage, filter } from './discovery.mjs'
import { server } from './fixtures.mjs'

await test('late search results keep focus on Sort until the viewer opens it', { timeout: 10000 }, async t => {
  const { page } = await discoveryPage(t)
  const pending = Promise.withResolvers()
  await page.route(`${server}/api/v1/search?offset=0&limit=24&q=Crossing`, route => {
    pending.resolve(route)
  })
  await page.getByText('Search', { exact: true }).click()
  const query = page.getByLabel('Search by title')
  await query.fill('Crossing')
  await page.keyboard.press('Enter')
  const request = await pending.promise
  await query.focus()
  await page.keyboard.press('ArrowDown')
  const sort = filter(page, 'sort')
  assert.equal(await sort.evaluate(button => button.matches(':focus')), true)

  await request.fulfill({ json: { ...listing([filmEntry()]), people: [] } })
  await page.getByText('The Crossing', { exact: true }).waitFor()
  await page.getByText('Results: 1', { exact: true }).waitFor()
  assert.equal(await sort.evaluate(button => button.matches(':focus')), true)
  await page.keyboard.press('Enter')
  assert.equal(await sort.getAttribute('aria-expanded'), 'true')
})
