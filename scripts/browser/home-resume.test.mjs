import assert from 'node:assert/strict'
import { test } from 'node:test'
import { home, movie, respond } from './catalog.mjs'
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
