import assert from 'node:assert/strict'
import { test } from 'node:test'
import { episode, home, movie, respond, season, show } from './catalog.mjs'
import { screen, server, withSession } from './fixtures.mjs'

async function wake(page) {
  await page.evaluate(() => {
    const host = globalThis
    const visibility = hidden => {
      Object.defineProperty(host.document, 'hidden', { value: hidden, configurable: true })
      host.document.dispatchEvent(new host.Event('visibilitychange'))
    }
    visibility(true)
    host.dispatchEvent(new host.Event('pagehide'))
    visibility(false)
    host.dispatchEvent(new host.Event('pageshow'))
  })
}

await test('series refresh and wake replace a cached episode suggestion without losing focus', async t => {
  const page = await screen(t)
  let title = 'Harbor dawn'
  let feeds = 0
  await page.route(`${server}/api/v1/home`, route => {
    feeds++
    return route.fulfill({ json: home({
      featured: [{ kind: 'tv', show: show() }],
      up_next: [{ ...episode(), season_id: 's1', title, id: `e${feeds}` }],
    }) })
  })
  await respond(page, 'shows/tv', { show: show(), seasons: [season()] })
  await withSession(page)
  await page.getByText('Harbour', { exact: true }).click()
  const action = page.locator('[data-key=episode]')
  await action.filter({ hasText: title }).waitFor()
  assert.equal(feeds, 1)
  title = 'Across the bay'
  await page.getByText('Refresh', { exact: true }).click()
  await action.filter({ hasText: title }).waitFor()
  await action.focus()
  title = 'The lighthouse'
  await wake(page)
  await action.filter({ hasText: title }).and(page.locator(':focus')).waitFor()
  assert.equal(feeds, 3)
})

await test('waking on Details refreshes only progress and restores Play when Start over disappears', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'items/m', movie())
  const state = { position_seconds: 45, duration_seconds: 120, completed: false }
  await respond(page, 'items/m/playback-state', state)
  await withSession(page)
  await page.getByText('Details', { exact: true }).click()
  await page.locator('[data-key=restart]').focus()
  let reads = 0
  await page.route(`${server}/api/v1/items/m/playback-state`, route => {
    reads++
    return route.fulfill({ json: { ...state, completed: true } })
  })
  const details = []
  page.on('request', request => {
    if (request.url().endsWith('/items/m')) details.push(request.url())
  })
  await wake(page)
  await page.getByText('Watched', { exact: true }).waitFor()
  await page.locator('[data-key=play]:focus').waitFor()
  assert.equal(reads, 1)
  assert.deepEqual(details, [])
})

await test('waking with Clear open never transfers confirmation to a newer playback revision', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await respond(page, 'items/m', movie())
  const snapshot = { viewer_id: 'viewer', version: 1, transport_read_only: true, revision: 3, outcome: 'current',
    state: { position_seconds: 45, duration_seconds: 120, completed: false } }
  const writes = []
  await page.route(`${server}/api/v1/items/m/playback-sync`, route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: snapshot })
    writes.push(route.request().postDataJSON())
    return route.fulfill({ json: { ...snapshot, outcome: 'conflict' } })
  })
  await withSession(page)
  await page.getByText('Details', { exact: true }).click()
  await page.locator('[data-key=clear]').click()
  snapshot.revision++
  snapshot.state.position_seconds = 90
  await wake(page)
  await page.getByText('1:30 / 2:00 · 1 min left').waitFor()
  await page.getByRole('dialog').getByRole('button', { name: 'Clear viewing progress' }).click()
  await page.getByRole('dialog').getByText('Could not save this change. Try again.').waitFor()
  assert.deepEqual(writes.map(write => write.base_revision), [3])
  await page.keyboard.press('Escape')
  await page.locator('[data-key=clear]').click()
  assert.equal(await page.getByRole('dialog').getByRole('alert').count(), 0)
})

await test('returning to Home updates Continue Watching once and follows a reordered title', async t => {
  const page = await screen(t)
  await respond(page, 'home', home())
  await withSession(page)
  await page.locator('[data-key=play]:focus').waitFor()
  await page.keyboard.press('ArrowDown')
  const focused = page.locator('[data-row=continue] [data-key="item:m"]:focus')
  await focused.waitFor()
  let requests = 0
  await page.route(`${server}/api/v1/home`, route => {
    requests++
    return route.fulfill({ json: home({ continue_watching: [
      movie({ id: 'n', title: 'Night Sky', position_seconds: 24, duration_seconds: 120 }),
      movie({ title: 'The Crossing', position_seconds: 90, duration_seconds: 120 }),
    ] }) })
  })
  await wake(page)
  await page.locator('[data-row=continue] .tile').first().getByText('Night Sky').waitFor()
  await focused.waitFor()
  assert.equal(await focused.locator('progress').evaluate(progress => progress.value), .75)
  assert.equal(requests, 1)
})

await test('Home follows a focused title across rail pages even when the spotlight stays first', async t => {
  const page = await screen(t)
  const items = Array.from({ length: 14 }, (_, i) => movie({
    id: `m${i}`, title: `Film ${i}`, position_seconds: 18, duration_seconds: 120,
  }))
  await respond(page, 'home', home({ continue_watching: items }))
  await withSession(page)
  await page.locator('[data-key=play]:focus').waitFor()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  const selected = page.locator('[data-key="item:m1"].tile:focus')
  await selected.waitFor()
  await respond(page, 'home', home({ continue_watching: [items[0], ...items.slice(2), items[1]] }))
  await wake(page)
  await page.locator('[data-key="item:m13"].tile').waitFor()
  await selected.waitFor()
  await page.getByRole('heading', { name: 'Film 1', exact: true }).waitFor()
})

await test('a Home response from before suspension cannot displace the new feed', async t => {
  const page = await screen(t)
  const pending = Promise.withResolvers()
  await respond(page, 'home', home({ continue_watching: [
    movie({ title: 'Fresh', position_seconds: 31, duration_seconds: 120 }),
  ] }))
  await page.route(`${server}/api/v1/home`, route => { pending.resolve(route) }, { times: 1 })
  await withSession(page)
  const stale = await pending.promise
  await wake(page)
  const fresh = page.getByRole('heading', { name: 'Fresh' })
  await fresh.waitFor()
  const done = page.waitForEvent('requestfinished', request => request === stale.request())
  await stale.fulfill({ json: home() })
  await done
  await page.getByText('Refresh').waitFor()
  assert.ok(await fresh.isVisible())
})
