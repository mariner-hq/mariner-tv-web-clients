import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen, server, withSession } from './fixtures.mjs'
import { home, movie, films, show, season, episode, listing, filmEntry, respond } from './catalog.mjs'

await test('Back finds a reordered card, even when it also occupies the spotlight', async t => {
  const page = await screen(t)
  await page.addInitScript(() => { delete Object.getOwnPropertyDescriptors })
  await respond(page, 'home', home())
  await respond(page, 'items/m', movie())
  await withSession(page)
  await page.getByText('Details', { exact: true }).waitFor()
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.locator(':focus').getAttribute('data-key'), 'item:m')
  await page.keyboard.press('Enter')
  await page.getByText('Add to favorites').waitFor()
  await respond(page, 'home', home({ continue_watching: home().continue_watching.reverse() }))
  await page.keyboard.press('Escape')
  await page.locator('.tile').nth(1).and(page.locator('[data-key="item:m"]:focus')).waitFor()
  assert.equal(await page.locator('.tile').nth(1).getAttribute('data-key'), 'item:m')
  assert.equal(await page.locator(':focus').getAttribute('data-key'), 'item:m')
})

await test('library paging preserves the current page through show, season and episode details', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'libraries', [films()])
  await respond(page, 'libraries/films/items?offset=0&limit=24', listing([filmEntry()], 0, 25))
  await respond(page, 'libraries/films/items?offset=24&limit=24',
    listing([{ kind: 'tv', show: show(), episode_count: 1 }], 24, 25))
  await respond(page, 'shows/tv', { show: show(), seasons: [season()] })
  await respond(page, 'seasons/s1', { season: season(), show: show() })
  await respond(page, 'seasons/s1/items?*', listing([episode()]))
  await respond(page, 'items/e1', episode())
  await withSession(page)
  for (const text of ['Libraries', 'Movies', 'Next page', 'Harbour', 'Season 1', 'Episode 1']) {
    await page.getByText(text, { exact: true }).first().click()
  }
  await page.getByText('Add to favorites').waitFor()
  for (const text of ['Season 1', 'Harbour', 'Movies']) {
    await page.keyboard.press('Escape')
    await page.getByRole('heading', { name: text }).waitFor()
  }
  await page.getByText('Previous page').waitFor()
})

await test('search encodes terms, favorites require confirmation and collection items open', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'search?offset=0&limit=24&q=Sea%20%26%20Sky', listing([filmEntry()]))
  await respond(page, 'items/m', movie())
  await respond(page, 'favorites?*', listing([movie({ favorited: true })]))
  await respond(page, 'collections', [{ id: 'c', name: 'Weekend', item_count: 1 }])
  await respond(page, 'smart-playlists', [])
  await respond(page, 'collections/c/items?*', listing([filmEntry()]))
  const methods = []
  await page.route(`${server}/api/v1/favorites/m`, route => {
    methods.push(route.request().method())
    return route.fulfill({ status: methods.length === 1 ? 500 : 204 })
  })
  await withSession(page)
  await page.getByText('Search', { exact: true }).click()
  await page.getByLabel('Search by title').fill('Sea & Sky')
  await page.keyboard.press('Enter')
  await page.getByText('The Crossing', { exact: true }).click()
  await page.getByText('Add to favorites').click()
  await page.getByRole('alert').waitFor()
  await page.getByText('Add to favorites').click()
  await page.getByText('Remove from favorites').click()
  await page.getByText('Add to favorites').waitFor()
  assert.deepEqual(methods, ['PUT', 'PUT', 'DELETE'])
  await page.getByText('Favorites', { exact: true }).click()
  await page.locator('.tile').waitFor()
  await page.getByText('Collections', { exact: true }).click()
  await page.getByText('Weekend').click()
  await page.getByText('The Crossing', { exact: true }).click()
  await page.getByText('Add to favorites').waitFor()
})

await test('artwork is authenticated, reused and restricted to server image routes', async t => {
  const page = await screen(t)
  const path = '/api/v1/items/m/images/poster'
  const image = movie({ poster_url: path, position_seconds: 1, duration_seconds: 60 })
  const bad = movie({ id: 'bad', poster_url: 'https://other.example.test/image' })
  await respond(page, 'home', home({ continue_watching: [image, bad] }))
  let loads = 0
  await page.route(`${server}${path}?size=thumb`, route => {
    loads++
    assert.equal(route.request().headers().authorization, 'Bearer test-token')
    return route.fulfill({ path: 'platforms/webos/icon.png', contentType: 'image/png' })
  })
  await withSession(page)
  await page.locator('.backdrop[src^="blob:"]').waitFor()
  await page.locator('.poster[src^="blob:"]').waitFor()
  assert.equal(loads, 1)
  assert.equal(await page.locator('.poster').nth(1).getAttribute('src'), 'logo.svg')
  await page.locator('#viewer').click()
  await page.getByText('Sign out').click()
  await page.getByLabel('Username').waitFor()
  assert.equal(await page.locator('.poster').count(), 0)
})
