import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen, server, withSession } from './fixtures.mjs'
import { filmEntry, home, listing, movie, respond, season, show, withCredits } from './catalog.mjs'
import { player } from './playback.mjs'

await test('series resume selects the matching season and returns to the show after playback', async t => {
  const { page, log } = await player(t)
  await respond(page, 'home', home({
    featured: [{ kind: 'tv', show: show(), episode_count: 2 }],
    continue_watching: [movie({ id: 'other', season_id: 'other', position_seconds: 10, duration_seconds: 60 }),
      movie({ season_id: 's1', position_seconds: 45, duration_seconds: 120 })],
  }))
  await respond(page, 'shows/tv', { show: show(), seasons: [season()] })
  await page.getByText('Refresh').click()
  await page.getByText('Harbour').click()
  await page.getByRole('button', { name: 'Resume · The Crossing' }).click()
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.equal(log.starts[0].start_seconds, 45)
  await page.keyboard.press('Escape')
  await page.getByRole('heading', { name: 'Harbour' }).waitFor()
  await page.locator('[data-key=episode]:focus').waitFor()
})

await test('a large crew stays bounded; person credits and genre browsing return to the exact card', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'items/m', withCredits())
  await respond(page, 'people/p12/credits?*', listing([filmEntry()]))
  await respond(page, 'genres/g/items?*', listing([filmEntry()]))
  await withSession(page)
  await page.getByText('Details', { exact: true }).click()
  await page.locator('[data-key=play]:focus').waitFor()
  assert.equal(await page.locator('[data-row=crew] .tile').count(), 12)
  await page.getByText('Next page').click()
  await page.locator('[data-key="person:p12"]:focus').waitFor()
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { name: 'Contributor 12' }).waitFor()
  await page.locator('[data-key="item:m"]:focus').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[data-key="person:p12"]:focus').waitFor()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { name: 'Drama' }).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[data-key="genre:g"]:focus').waitFor()
})

await test('search suggestions and people survive switching tabs, with focus restored per tab', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'favorites?*', listing([]))
  const result = { ...listing([filmEntry()]), people: [{ id: 'p', name: 'Ana Ruiz' }] }
  await respond(page, 'search?offset=0&limit=24&q=Anq', { ...result, suggestion: 'Ana' })
  await respond(page, 'search?offset=0&limit=24&q=Ana', result)
  await withSession(page)
  const tab = name => page.getByRole('navigation').getByText(name, { exact: true }).click()
  await tab('Search')
  await page.getByLabel('Search by title').fill('Anq')
  await page.keyboard.press('Enter')
  await page.getByText('Showing results for “Ana”').click()
  await page.locator('[data-key="person:p"]:focus').waitFor()
  await page.keyboard.press('ArrowDown')
  await page.locator('[data-key="item:m"]:focus').waitFor()
  await tab('Favorites')
  await page.getByText(/Open a movie/).waitFor()
  await tab('Search')
  await page.locator('[data-key="item:m"]:focus').waitFor()
  assert.equal(await page.getByLabel('Search by title').inputValue(), 'Ana')
})

await test('Back after playback waits for the save before reloading Continue Watching', async t => {
  const { page, item } = await player(t)
  const { promise, resolve } = Promise.withResolvers()
  await page.route(`${item}/playback-state`, route => {
    if (route.request().method() === 'PUT') resolve(route)
    else return route.fallback()
  })
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > 0.5)
  let saved = false
  await page.route(`${server}/api/v1/home`, route => route.fulfill({ json: home({
    continue_watching: [movie({ title: saved ? 'Updated' : 'Stale', position_seconds: 46, duration_seconds: 120 })],
  }) }))
  await page.keyboard.press('Escape')
  const pending = await promise
  await page.getByText('Loading…').waitFor()
  saved = true
  await pending.fulfill({ status: 204 })
  await page.getByRole('heading', { name: 'Updated' }).waitFor()
})

await test('cancelling removal preserves the collection; a failed write is retryable', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'collections', [{ id: 'c', name: 'Weekend', item_count: 1 }])
  await respond(page, 'smart-playlists', [])
  await respond(page, 'items/m', movie())
  let attempts = 0
  await page.route(`${server}/api/v1/collections/c/items?*`, route =>
    route.fulfill({ json: listing(attempts === 2 ? [] : [filmEntry()]) }))
  await page.route(`${server}/api/v1/collections/c/items/m`, route => {
    assert.equal(route.request().method(), 'DELETE')
    return route.fulfill({ status: ++attempts === 1 ? 500 : 204 })
  })
  await withSession(page)
  const remove = page.getByRole('button', { name: 'Remove from collection' })
  await page.getByText('Collections', { exact: true }).click()
  await page.getByText('Weekend').click()
  await page.getByText('The Crossing').click()
  await remove.click()
  await page.locator('[data-row=confirm] button:focus').waitFor()
  await page.keyboard.press('Enter')
  await page.locator('[data-key=remove]:focus').waitFor()
  assert.equal(attempts, 0)
  await remove.click()
  await remove.click()
  await page.getByRole('alert').waitFor()
  await remove.click()
  await page.getByText(/Open a movie, episode/).waitFor()
  assert.equal(attempts, 2)
})
