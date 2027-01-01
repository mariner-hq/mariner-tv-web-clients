import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, listing, movie, respond, season, show } from './catalog.mjs'
import { server } from './fixtures.mjs'
import { nextEpisode, player } from './playback.mjs'

const current = () => movie({ season_id: 's1', episode_number: 25, art_chain_resolved: true,
  position_seconds: 45, duration_seconds: 120 })
const snapshot = state => ({ viewer_id: 'viewer', version: 1, transport_read_only: true, revision: 3, outcome: 'current', state })

async function series(t, sync = false) {
  const { page, log, item } = await player(t, 120, sync ? 'webos' : 'tizen')
  await respond(page, 'home', home({ continue_watching: [current()] }))
  await respond(page, 'seasons/s1', { season: season(), show: show() })
  await respond(page, 'shows/tv/seasons', [season(), { id: 's2', season_number: 2 }])
  if (sync) await page.route(`${item}/playback-sync`, route => {
    const data = snapshot({ position_seconds: 45, duration_seconds: 120, completed: false })
    if (route.request().method() === 'POST') data.launch_id = 'first'
    if (route.request().method() === 'PUT') data.outcome = 'applied'
    return route.fulfill({ json: data })
  })
  await page.reload()
  await page.getByText('Resume', { exact: true }).click()
  await page.getByText('Pause', { exact: true }).click()
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor()
  const open = page.getByRole('button', { name: 'Episodes', exact: true })
  const drawer = page.getByRole('dialog', { name: 'Episodes' })
  return { page, log, open, drawer }
}

await test('locate the current episode, batch visible history and browse pages without replacing a paused reader', async t => {
  const { page, log, open, drawer } = await series(t, true)
  const first = Array.from({ length: 24 }, (_, i) => movie({ id: `e${i}`, title: `Title ${i}` }))
  await respond(page, 'seasons/s1/items?offset=0&limit=24', listing(first, 0, 29))
  await respond(page, 'seasons/s1/items?offset=24&limit=24', listing([current(), movie({ id: 'e26', title: 'The storm' }),
    movie({ id: 'gone', missing_since: 10 }), movie({ id: 'hidden', title: 'Fog', position_seconds: 17, duration_seconds: 90 }),
    movie({ id: 'new', title: 'Beacon', position_seconds: 21, duration_seconds: 60 })], 24, 29))
  const batches = []
  await page.route(`${server}/api/v1/playback-sync/snapshots`, route => {
    assert.equal(route.request().headers().authorization, 'Bearer test-token')
    const { item_ids } = route.request().postDataJSON()
    batches.push(item_ids)
    const items = item_ids.map(media_item_id => ({ media_item_id, snapshot: media_item_id === 'hidden' ? null :
      snapshot(media_item_id === 'new' ? null : { completed: media_item_id === 'e26', position_seconds: 45, duration_seconds: 120 }) }))
    return route.fulfill({ json: { version: 1, items } })
  })
  await open.click()
  await drawer.locator('button:focus').filter({ hasText: 'The Crossing' }).waitFor()
  await drawer.getByText('Watched', { exact: true }).waitFor()
  assert.deepEqual(batches, [['m', 'e26', 'hidden', 'new']])
  assert.equal(await drawer.getByText(/Resume/).count(), 1)
  assert.equal(await drawer.locator('button:disabled').filter({ hasText: 'Unavailable' }).count(), 1)
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await drawer.locator('button:focus').filter({ hasText: 'Title 0' }).waitFor()
  await drawer.getByText('Next page').click()
  await drawer.locator('button:focus').filter({ hasText: 'The Crossing' }).waitFor()
  await page.keyboard.press('Enter')
  await page.locator('button:focus').filter({ hasText: 'Episodes' }).waitFor()
  assert.equal(await page.locator('video').evaluate(video => video.paused), true)
  assert.equal(log.starts.length, 1)
  assert.deepEqual(log.stops, [])
})

await test('a legacy server can retry the season, skip missing files and open a different season with the remote', async t => {
  const { page, log, open, drawer } = await series(t)
  await nextEpisode(page)
  let attempts = 0
  await page.route('**/seasons/s1/items?*', route => ++attempts === 1 ? route.fulfill({ status: 503 }) :
    route.fulfill({ json: listing([current()]) }))
  await respond(page, 'seasons/s2/items?offset=0&limit=24', listing([
    movie({ id: 'gone', missing_since: 10 }), movie({ id: 'n', title: null, episode_number: 2, position_seconds: 12, duration_seconds: 120 }),
  ]))
  await open.click()
  await drawer.getByText(/Try again/).click()
  await drawer.locator('button:focus').filter({ hasText: 'The Crossing' }).waitFor()
  await drawer.locator('[data-row=seasons] button:enabled').waitFor()
  for (const key of ['ArrowUp', 'Enter', 'Escape']) await page.keyboard.press(key)
  await drawer.locator('button:focus').filter({ hasText: 'The Crossing' }).waitFor()
  for (const key of ['ArrowUp', 'Enter', 'ArrowDown', 'Enter']) await page.keyboard.press(key)
  await drawer.locator('button:focus').filter({ hasText: 'Episode 2' }).waitFor()
  await drawer.getByText('Resume · 0:12').waitFor()
  const started = page.waitForRequest(/items\/n\/hls\?/)
  await page.keyboard.press('Enter')
  assert.match((await started).url(), /start_seconds=12/)
  await page.getByText('Pause', { exact: true }).waitFor()
  await open.waitFor()
  assert.deepEqual(log.stops, [log.starts[0].reader])
})

await test('discard the entire batch if a snapshot belongs to another viewer', async t => {
  const { page, open, drawer } = await series(t, true)
  await respond(page, 'seasons/s1/items?offset=0&limit=24', listing([current(), movie({ id: 'e26' })]))
  const watched = snapshot({ completed: true, position_seconds: 50, duration_seconds: 50 })
  await respond(page, 'playback-sync/snapshots', { version: 1, items: [
    { media_item_id: 'm', snapshot: watched }, { media_item_id: 'e26', snapshot: { ...watched, viewer_id: 'other' } },
  ] })
  const batch = page.waitForResponse('**/playback-sync/snapshots')
  await open.click()
  await (await batch).finished()
  await page.keyboard.press('ArrowDown')
  assert.equal(await drawer.getByText(/Watched/).count(), 0)
  await page.keyboard.press('Escape')
  await page.locator('button:focus').filter({ hasText: 'Episodes' }).waitFor()
})

await test('Back during page discovery stops further requests and restores the Episodes control', async t => {
  const { page, log, drawer } = await series(t, true)
  let release
  const held = new Promise(resolve => { release = resolve })
  const requests = []
  await page.route('**/seasons/s1/items?*', async route => {
    requests.push(route.request().url())
    await held
    await route.fulfill({ json: listing([movie({ id: 'early' })], 0, 25) })
  })
  const first = page.waitForRequest('**/seasons/s1/items?*')
  const done = page.waitForResponse('**/seasons/s1/items?*')
  await page.getByRole('button', { name: 'Play', exact: true }).focus()
  await page.keyboard.press('ArrowDown')
  for (let i = 0; i < 7 && !await page.locator('button:focus').filter({ hasText: 'Episodes' }).count(); i++) {
    await page.keyboard.press('ArrowRight')
  }
  await page.keyboard.press('Enter')
  await first
  await drawer.getByRole('status').waitFor()
  await page.keyboard.press('Escape')
  release()
  await (await done).finished()
  await page.locator('button:focus').filter({ hasText: 'Episodes' }).waitFor()
  await page.keyboard.press('Space')
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.equal(requests.length, 1)
  assert.equal(log.starts.length, 1)
})

await test('season selector failure leaves episodes accessible and the season list retryable', async t => {
  const { page, open, drawer } = await series(t)
  await respond(page, 'seasons/s1/items?offset=0&limit=24', listing([current()]))
  await page.route('**/shows/tv/seasons', route => route.fulfill({ status: 503 }), { times: 1 })
  await open.click()
  await drawer.locator('button:focus').filter({ hasText: 'The Crossing' }).waitFor()
  await drawer.getByText('Seasons · Try again').click()
  await drawer.locator('[data-row=seasons] button:enabled').filter({ hasText: 'Season 1' }).click()
  await drawer.getByText('Season 2').waitFor()
})

await test('previous episode follows the server across seasons and resumes the destination', async t => {
  const { page, log } = await player(t)
  await nextEpisode(page)
  await respond(page, 'items/m/previous-episode', { id: 'n', title: 'Last winter', season_number: 1 })
  await page.route('**/items/m/next-up', route => route.fulfill({ status: 204 }))
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  const previous = page.getByRole('button', { name: 'Previous episode' })
  await previous.focus()
  await previous.getByText('Last winter').waitFor()
  const started = page.waitForRequest(/items\/n\/hls\?/)
  await page.keyboard.press('Enter')
  assert.match((await started).url(), /start_seconds=12/)
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.equal(await previous.count(), 0)
  assert.deepEqual(log.stops, [log.starts[0].reader])
})
