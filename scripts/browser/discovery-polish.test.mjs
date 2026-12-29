import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, listing, respond } from './catalog.mjs'
import { discoveryPage, filter, result } from './discovery.mjs'
import { screen, withSession } from './fixtures.mjs'

await test('Search shortcuts apply the draft title and a single sort with the remote', async t => {
  const { page, requests } = await discoveryPage(t)
  await page.getByText('Search', { exact: true }).click()
  await page.getByLabel('Search by title').fill(' Bay ')
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowRight']) await page.keyboard.press(key)
  assert.equal(await page.locator(':focus').innerText(), 'Highest rated')
  assert.equal(requests.length, 0)
  await page.keyboard.press('Enter')
  await result(page, 1)
  assert.equal(requests.length, 1)
  assert.deepEqual(requests[0].sorts, ['rating_desc'])
  assert.equal(requests[0].filter.children[0].value.value, 'Bay')
  assert.equal(await filter(page, 'sort').getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('[data-row=shortcuts]').count(), 0)
  await filter(page, 'clear').click()
  await page.getByRole('button', { name: 'Unwatched', exact: true }).click()
  await result(page, 2)
  assert.equal(requests[1].filter.children[0].value.value, false)
})

await test('Spanish Search can recover from an empty result and reach directories', async t => {
  const page = await screen(t)
  await respond(page, 'me/preferences', { preferences: [{ key: 'interface.language', value: 'es' }] })
  await respond(page, 'home', home())
  await respond(page, 'search?offset=0&limit=24&q=XYZ', { ...listing([]), people: [] })
  await withSession(page)
  await page.getByText('Buscar', { exact: true }).click()
  const query = page.locator('[data-key=query]')
  await query.fill('XYZ')
  await page.keyboard.press('Enter')
  await page.getByText('Sin resultados. Prueba otro título.').waitFor()
  await filter(page, 'clear').focus()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Novedades' }).waitFor()
  assert.equal(await query.inputValue(), '')
  await page.getByRole('button', { name: 'Sin ver', exact: true }).focus()
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.locator(':focus').getAttribute('data-key'), 'party')
})
