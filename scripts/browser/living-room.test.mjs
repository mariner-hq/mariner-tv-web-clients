import assert from 'node:assert/strict'
import { test } from 'node:test'
import { episode, home, listing, movie, respond, season, show } from './catalog.mjs'
import { discoveryPage, result } from './discovery.mjs'
import { screen, server, withSession } from './fixtures.mjs'

await test('detail progress uses the latest viewer position and hides stale progress after completion', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'items/m', movie({ position_seconds: 30, duration_seconds: 120 }))
  const state = { position_seconds: 90, duration_seconds: 120, completed: false }
  await respond(page, 'items/m/playback-state', state)
  await withSession(page)
  await page.getByText('Details', { exact: true }).click()
  await page.getByText('1:30 / 2:00 · 1 min left').waitFor()
  assert.equal(await page.locator('.detail progress').getAttribute('value'), '0.75')
  await respond(page, 'items/m/playback-state', { ...state, completed: true })
  await page.getByText('Refresh').click()
  await page.getByText('Watched', { exact: true }).waitFor()
  assert.equal(await page.locator('progress').count(), 0)
})

await test('Home library shortcuts support title filtering and fast paging without losing scope', async t => {
  const { page, requests } = await discoveryPage(t)
  await page.locator('[data-row=libraries] button').click()
  await page.getByLabel('Search by title').fill('Bay')
  await page.keyboard.press('Enter')
  await result(page, 1)
  await page.keyboard.press('PageDown')
  await result(page, 2)
  await page.keyboard.press('PageUp')
  await result(page, 3)
  assert.deepEqual(requests.map(body => body.offset), [0, 24, 0])
  for (const body of requests) {
    assert.deepEqual(body.scope, { kind: 'library', id: 'films' })
    assert.deepEqual(body.filter.children, [{ kind: 'clause', field: 'title', operator: 'contains',
      value: { type: 'text', value: 'Bay' } }])
  }
  await page.keyboard.press('Escape')
  await page.locator('[data-row=libraries] button:focus').waitFor()
})

await test('series without a suggestion can retry and skip missing episodes and specials', async t => {
  const page = await screen(t)
  await respond(page, 'home', home({ featured: [{ kind: 'tv', show: show() }] }))
  await respond(page, 'shows/tv', { show: show(), seasons: [{ id: 'special', season_number: 0 }, season()] })
  await respond(page, 'seasons/special/items?*', listing([{ ...episode(), title: 'Special' }]))
  await respond(page, 'seasons/s1/items?*', listing([{ ...episode(), missing_since: 1 },
    { ...episode(), id: 'e2', title: 'Into the blue' }]))
  await page.route(`${server}/api/v1/seasons/s1/items?*`, route => route.fulfill({ status: 503 }), { times: 1 })
  await withSession(page)
  await page.getByText('Harbour').click()
  await page.getByText(/Find first episode/).waitFor()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Play · Into the blue' }).waitFor()
  assert.equal(await page.locator(':focus').getAttribute('data-key'), 'episode')
})

await test('the local editor loads on demand and a failed script can be retried by remote', async t => {
  const page = await screen(t)
  await page.addInitScript(() => {
    const head = globalThis.HTMLHeadElement.prototype
    const append = head.appendChild
    head.appendChild = function (node) {
      if (node.src?.endsWith('/Editor.js')) {
        head.appendChild = append
        node.src = 'missing.js'
      }
      return append.call(this, node)
    }
  })
  await respond(page, 'home', home())
  await respond(page, 'collections', [])
  await respond(page, 'smart-playlists', [])
  await withSession(page)
  await page.getByText('Collections', { exact: true }).click()
  await page.locator('[data-key=create]:focus').waitFor()
  assert.equal(await page.evaluate(() => !!(globalThis.MarinerPlayer || globalThis.MarinerEditor)), false)
  await page.keyboard.press('Enter')
  await page.locator('[data-row=retry] button:focus').waitFor()
  await page.keyboard.press('Enter')
  await page.getByLabel('Collection name').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[data-key=create]:focus').waitFor()
})
