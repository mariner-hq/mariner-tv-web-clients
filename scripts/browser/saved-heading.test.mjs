import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen, server, withSession } from './fixtures.mjs'
import { home, listing, movie, respond } from './catalog.mjs'

await test('Favorites reuses visible posters for the header without extra artwork requests', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  const items = Array.from({ length: 6 }, (_, index) => movie({
    id: `m${index}`, poster_url: `/api/v1/items/m${index}/images/poster`, favorited: true,
  }))
  await respond(page, 'favorites?*', listing(items))
  const requests = []
  await page.route(`${server}/api/v1/items/*/images/poster?size=thumb`, route => {
    requests.push(route.request().url())
    return route.fulfill({ path: 'platforms/webos/icon.png', contentType: 'image/png' })
  })
  await withSession(page)
  await page.locator('nav').getByText('Favorites').click()
  await page.locator('.mosaic img[src^=blob]').nth(3).waitFor()
  await page.locator('.tile .poster[src^=blob]').nth(5).waitFor()
  assert.equal(requests.length, 6)
  assert.equal(await page.locator('.jacket').first().getAttribute('src'),
    await page.locator('.tile .poster').first().getAttribute('src'))
  await page.locator('.tile:focus').waitFor()
})
