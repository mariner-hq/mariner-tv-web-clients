import assert from 'node:assert/strict'
import { test } from 'node:test'
import { listing, respond } from './catalog.mjs'
import { discoveryPage, filter, result } from './discovery.mjs'

await test('library sorts and unwatched favorites retain the library across pages and reset', async t => {
  const { page, requests } = await discoveryPage(t)
  await page.getByText('Libraries', { exact: true }).click()
  await page.getByText('Movies', { exact: true }).first().click()
  await page.getByText('The Crossing', { exact: true }).waitFor()
  await filter(page, 'sort').focus()
  for (const key of ['Enter', 'ArrowRight', 'Enter']) await page.keyboard.press(key)
  await result(page, 1)
  assert.deepEqual(requests[0], {
    scope: { kind: 'library', id: 'films' }, offset: 0, limit: 24, sorts: ['title_desc'],
  })
  await filter(page, 'watched').click()
  await page.keyboard.press('Enter')
  await result(page, 2)
  await filter(page, 'favorites').click()
  await result(page, 3)
  await page.getByText('Next page').click()
  await result(page, 4)
  assert.deepEqual(requests[3], {
    scope: { kind: 'favorites' }, offset: 24, limit: 24, sorts: ['title_desc'],
    filter: { kind: 'group', conjunction: 'and', children: [
      { kind: 'clause', field: 'library', operator: 'eq', value: { type: 'text', value: 'films' } },
      { kind: 'clause', field: 'watched', operator: 'eq', value: { type: 'bool', value: false } },
    ] },
  })
  await filter(page, 'clear').click()
  await page.getByText('The Crossing', { exact: true }).waitFor()
})

await test('search supports genre without a title, person lookup, year validation and Back', async t => {
  const { page, requests } = await discoveryPage(t)
  await respond(page, 'genres', [{ id: 'g', name: 'Drama', item_count: 7 }])
  await respond(page, 'search?offset=0&limit=24&q=Ana%20Ruiz', {
    ...listing([]), people: [{ id: 'p', name: 'Ana Ruiz' }],
  })
  await page.getByText('Search', { exact: true }).click()
  await page.getByLabel('Search by title').focus()
  for (const key of ['ArrowDown', 'ArrowRight', 'Enter']) await page.keyboard.press(key)
  await page.getByText('Drama', { exact: true }).click()
  await result(page, 1)
  await filter(page, 'year').click()
  await page.getByLabel('Year', { exact: true }).fill('20')
  await page.keyboard.press('Enter')
  await page.getByRole('alert').waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await page.locator(':focus').getAttribute('data-key'), 'year')
  await page.keyboard.press('Enter')
  await page.getByLabel('Year', { exact: true }).fill('2020')
  await page.keyboard.press('Enter')
  await result(page, 2)
  await filter(page, 'person').click()
  await page.getByLabel('Cast or crew name').fill('Ana Ruiz')
  await page.keyboard.press('Enter')
  await page.getByText('Ana Ruiz', { exact: true }).click()
  await result(page, 3)
  assert.deepEqual(requests[2].scope, { kind: 'all' })
  assert.deepEqual(requests[2].filter.children, [
    { kind: 'clause', field: 'genre', operator: 'in', value: { type: 'text_list', value: ['g'] } },
    { kind: 'clause', field: 'person', operator: 'in', value: { type: 'text_list', value: ['p'] } },
    { kind: 'clause', field: 'year', operator: 'gte', value: { type: 'number', value: 2020 } },
    { kind: 'clause', field: 'year', operator: 'lte', value: { type: 'number', value: 2020 } },
  ])
})
