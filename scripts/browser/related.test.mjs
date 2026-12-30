import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screen, withSession } from './fixtures.mjs'
import { filmEntry, home, listing, respond, season, show } from './catalog.mjs'

async function openSeries(page, genres = []) {
  await respond(page, 'home', home({ featured: [{ kind: 'tv', show: show() }] }))
  await respond(page, 'shows/tv', { show: show(), seasons: [season()], genres })
  await withSession(page)
  await page.getByText(show().title, { exact: true }).first().click()
  const row = page.locator('[data-row=related]')
  await row.waitFor()
  return row
}

await test('series without genres preserve ranked order, exclude the source and open show details', async t => {
  const page = await screen(t)
  const next = { id: 'next', title: 'West Coast' }
  await respond(page, 'shows/tv/related', [next, show(), { id: 'east', title: 'East Coast' }])
  await respond(page, 'shows/next', { show: next, seasons: [season()] })
  const row = await openSeries(page)
  assert.deepEqual(await row.locator('b').allTextContents(), ['West Coast', 'East Coast'])
  await row.getByText(next.title).click()
  await page.getByRole('heading', { name: next.title }).waitFor()
})

await test('older servers without ranked shows fall back to other series in the genre', async t => {
  const page = await screen(t)
  await respond(page, 'genres/g/items?offset=0&limit=24', listing([
    filmEntry(), { kind: 'tv', show: show() }, { kind: 'tv', show: { id: 'other', title: 'High Tide' } },
  ]))
  const row = await openSeries(page, [{ id: 'g', name: 'Drama' }])
  assert.deepEqual(await row.locator('b').allTextContents(), ['High Tide'])
})
