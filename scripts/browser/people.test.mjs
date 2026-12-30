import assert from 'node:assert/strict'
import { test } from 'node:test'
import { URL } from 'node:url'
import { screen, server, withSession } from './fixtures.mjs'
import { filmEntry, home, listing, movie, respond, withCredits } from './catalog.mjs'

await test('deep cast and film history survives tab changes and releases each level on Back', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'items/m', movie({ cast: [{ person_id: 'p', name: 'Ana Ruiz' }] }))
  await respond(page, 'people/p', { id: 'p', name: 'Ana Ruiz' })
  await respond(page, 'people/p/credits?*', listing([filmEntry()]))
  await respond(page, 'favorites?*', listing([]))
  await withSession(page)
  const nav = page.getByRole('navigation')
  await page.getByText('Details', { exact: true }).click()
  const credit = page.locator('[data-row=cast] [data-key="person:p"]')
  const film = page.locator('.tile[data-key="item:m"]:focus')
  for (let i = 0; i < 8; i++) {
    await credit.click()
    await film.press('Enter')
  }
  await credit.focus()
  await nav.getByText('Favorites').click()
  await nav.getByText('Home').click()
  await credit.and(page.locator(':focus')).waitFor()
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Escape')
    await film.waitFor()
    await page.keyboard.press('Escape')
    await credit.and(page.locator(':focus')).waitFor()
  }
  await page.keyboard.press('Escape')
  await page.getByText('Details', { exact: true }).and(page.locator(':focus')).waitFor()
})

await test('People keeps role and order through paging and Back; details show portrait and credit count', async t => {
  const page = await screen(t)
  const person = { id: 'p', name: 'Ana Ruiz', credit_count: 7 }
  await respond(page, 'home', home())
  await respond(page, 'people/p', { ...person, headshot_url: '/api/v1/people/p/images/headshot' })
  await respond(page, 'people/p/credits?*', listing([filmEntry()]))
  await page.route(`${server}/api/v1/people/p/images/headshot?size=thumb`, route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="90"/>',
  }))
  const queries = []
  await page.route(`${server}/api/v1/people?*`, route => {
    const params = new URL(route.request().url()).searchParams
    queries.push(Object.fromEntries(params))
    return route.fulfill({ json: { people: [person], offset: Number(params.get('offset')), total: 25, limit: 24 } })
  })
  await withSession(page)
  await page.getByRole('navigation').getByText('Search').click()
  await page.locator('[data-key=people]').click()
  const focused = page.locator('[data-key="person:p"]:focus')
  for (const key of ['role', 'order', 'next', 'role']) {
    await focused.waitFor()
    await page.locator(`[data-key=${key}]`).click()
  }
  await focused.waitFor()
  assert.deepEqual(queries.at(-2), { offset: '24', limit: '24', role: 'actor', sort: 'name', direction: 'asc' })
  assert.deepEqual(queries.at(-1), { offset: '0', limit: '24', role: 'director', sort: 'name', direction: 'asc' })
  const count = queries.length
  await page.keyboard.press('Enter')
  await page.locator('[data-key="item:m"]:focus').waitFor()
  await page.locator('.person .portrait[src^="blob:"]').waitFor()
  await page.getByText('Credits: 7').waitFor()
  await page.keyboard.press('Escape')
  await focused.waitFor()
  assert.equal(queries.length, count)
  await page.getByText('Role: Directors').waitFor()
  await page.getByText('Sort: Name A–Z').waitFor()
})

await test('movie details show ranked recommendations without a genre and preserve server order', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'items/m', movie())
  await respond(page, 'items/m/related', listing(['Second', 'First'].map(title => ({
    kind: 'movie', item: movie({ id: title, title }),
  }))))
  await withSession(page)
  await page.getByText('Details', { exact: true }).click()
  const row = page.locator('[data-row=related]')
  await row.waitFor()
  assert.deepEqual(await row.locator('b').allTextContents(), ['Second', 'First'])
})

await test('opening a profile leaves the current page of related movies in place', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'items/m', movie())
  await respond(page, 'items/m/related', listing(Array.from({ length: 15 }, (_, i) => ({
    kind: 'movie', item: movie({ id: `m${i}`, title: `Film ${i}` }),
  }))))
  await withSession(page)
  await page.getByText('Details', { exact: true }).click()
  const row = page.locator('[data-row=related]')
  await row.getByText('Next page').click()
  await row.getByText('Film 12').waitFor()
  await page.locator('#viewer').click()
  await page.getByText('Sign out').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('#viewer:focus').waitFor()
  assert.deepEqual(await row.locator('b').allTextContents(), ['Film 12', 'Film 13', 'Film 14'])
})

await test('a slow genre fallback leaves Play available and related titles exclude the current movie', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'items/m', withCredits(0))
  const pending = Promise.withResolvers()
  await page.route(`${server}/api/v1/genres/g/items?offset=0&limit=24`, async route => {
    await pending.promise
    await route.fulfill({ json: listing([filmEntry(), { kind: 'movie', item: movie({ id: 'n', title: 'Night Sky' }) }]) })
  })
  await withSession(page)
  await page.getByText('Details', { exact: true }).click()
  await page.locator('[data-key=play]:focus').waitFor()
  pending.resolve()
  const row = page.locator('[data-row=related]')
  await row.getByText('Night Sky').waitFor()
  assert.equal(await row.locator('.tile').count(), 1)
  assert.equal(await page.locator('[data-key=play]:focus').count(), 1)
})
