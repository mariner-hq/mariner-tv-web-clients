import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, movie, listing, respond } from './catalog.mjs'
import { screen, server, withSession } from './fixtures.mjs'
import { player } from './playback.mjs'

await test('a late restart preference keeps explicit Resume available', async t => {
  const { page, log } = await player(t)
  const pending = Promise.withResolvers()
  await page.route(`${server}/api/v1/me/preferences`, route => { pending.resolve(route) }, { times: 1 })
  await page.reload()
  await page.getByText('Resume', { exact: true }).waitFor()
  await (await pending.promise).fulfill({ json: { preferences: [{ key: 'playback.resume_behaviour', value: 'restart' }] } })
  await page.locator('[data-key=restart]').filter({ hasText: 'Resume' }).waitFor()
  await page.getByText('Resume', { exact: true }).click()
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.equal(log.starts[0].start_seconds, 45)
})

await test('Resume can start HLS while the decoder script is still loading without a second position lookup', async t => {
  const { page, item } = await player(t)
  let lookups = 0
  await page.route(`${item}/playback-state`, route => { lookups++; return route.fallback() })
  const blocked = Promise.withResolvers()
  await page.route('**/hls.js', route => { blocked.resolve(route) })
  const start = page.waitForRequest(`${item}/hls?*`)
  await page.keyboard.press('Enter')
  const script = await blocked.promise
  assert.match((await start).url(), /start_seconds=45/)
  assert.equal(lookups, 0)
  await script.continue()
  await page.getByText('Pause', { exact: true }).waitFor()
})

await test('leaving a poster grid cancels obsolete downloads and Back reuses the listing until refresh', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  const movies = Array.from({ length: 24 }, (_, i) => ({ kind: 'movie', item: movie({
    id: `m${i}`, title: `Film ${i}`, poster_url: `/api/v1/items/m${i}/images/poster`,
  }) }))
  let loads = 0
  await page.route(`${server}/api/v1/libraries/films/items?*`, route => {
    loads++
    return route.fulfill({ json: listing(movies) })
  })
  await respond(page, 'items/m0', movie({ id: 'm0' }))
  const active = []
  await page.route(`${server}/api/v1/items/*/images/poster`, route => { active.push(route) })
  await withSession(page)
  await page.locator('[data-row=libraries] button').click()
  await page.locator('.tile:focus').waitFor()
  await page.waitForFunction(() => globalThis.document.querySelectorAll('.poster').length === 24)
  const cancelled = page.waitForEvent('requestfailed', req => req.url().endsWith('/images/poster'))
  await page.getByText('Film 0', { exact: true }).click()
  await page.locator('.detail').waitFor()
  await cancelled
  assert.ok(active.length > 0 && active.length <= 4)
  await page.keyboard.press('Escape')
  await page.locator('.tile:focus').waitFor()
  assert.equal(loads, 1)
  await page.getByText('Refresh').click()
  await page.locator('.tile:focus').waitFor()
  assert.equal(loads, 2)
})
