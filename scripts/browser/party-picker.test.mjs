import assert from 'node:assert/strict'
import { test } from 'node:test'
import { episode, filmEntry, listing, movie, respond, season, show } from './catalog.mjs'
import { hold, root, setup } from './party.mjs'

await test('Back out of the picker during creation leaves the late room', async t => {
  const { page, detail } = await setup(t)
  await respond(page, 'search?*', listing([filmEntry()]))
  await pick(page)
  const pending = await hold(page, root)
  await page.locator('[data-row=join] button:focus').press('Enter')
  const route = await pending()
  await page.keyboard.press('Escape')
  const left = page.waitForRequest(`${root}/group/leave`)
  await route.fulfill({ json: detail })
  await left
  await page.locator('[data-row=create] button:focus').waitFor()
})

async function pick(page) {
  await page.getByText('Search', { exact: true }).click()
  await page.locator('article').getByText('Watch Together').click()
  await page.getByText('Create party').click()
  await page.locator('input:focus').fill('harbour')
  await page.keyboard.press('Enter')
}

await test('directory picker skips missing titles and music, and creates a movie room', async t => {
  const { page } = await setup(t)
  await respond(page, 'search?*', listing([
    { kind: 'music', item: movie({ id: 'song' }) },
    { kind: 'movie', item: movie({ missing_since: 1 }) }, filmEntry(),
  ]))
  await pick(page)
  await page.locator('[data-row=join] button:focus').waitFor()
  assert.equal(await page.locator('[data-row=join]').count(), 1)
  await page.keyboard.press('Enter')
  await page.getByText('Lobby', { exact: true }).waitFor()
})

await test('directory picker drills into series, restores focus on Back and creates an episode room', async t => {
  const { page, detail } = await setup(t)
  detail.item_id = 'e1'
  await respond(page, 'search?*', listing([filmEntry(), { kind: 'tv', show: show() }]))
  await respond(page, 'shows/tv', { show: show(), seasons: [season()] })
  await respond(page, 'seasons/s1/items?*', listing([episode()]))
  await pick(page)
  await page.getByText('Harbour').click()
  await page.getByText('Season 1').waitFor()
  await page.keyboard.press('Escape')
  for (const id of ['tv', 's1', 'e1']) {
    await page.locator(`[data-id=${id}]:focus`).waitFor()
    await page.keyboard.press('Enter')
  }
  await page.getByText('Lobby', { exact: true }).waitFor()
})
