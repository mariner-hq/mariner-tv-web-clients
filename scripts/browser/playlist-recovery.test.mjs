import assert from 'node:assert/strict'
import { test } from 'node:test'
import { player } from './playback.mjs'

const master = '**/session-1/master.m3u8'

await test('brief network and gateway failures recover on the same authenticated reader', async t => {
  const { page, log } = await player(t)
  let attempts = 0
  await page.route(master, route => {
    assert.equal(route.request().headers().authorization, 'Bearer test-token')
    attempts++
    if (attempts === 1) return route.abort('connectionreset')
    if (attempts === 2) return route.fulfill({ status: 502 })
    return route.fallback()
  })
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.equal(attempts, 3)
  assert.equal(log.starts.length, 1)
  assert.deepEqual(log.stops, [])
})

for (const [status, limit] of [[403, 1], [503, 3]]) {
  await test(`playlist HTTP ${status} returns focus to Retry after ${limit} request(s)`, async t => {
    const { page, log } = await player(t)
    let attempts = 0
    await page.route(master, route => {
      attempts++
      return route.fulfill({ status })
    })
    await page.keyboard.press('Enter')
    await page.locator('.hud button:focus').filter({ hasText: 'Try again' }).waitFor()
    assert.equal(attempts, limit)
    assert.deepEqual(log.saves, [])
    await page.keyboard.press('Enter')
    await page.getByText('Pause', { exact: true }).waitFor()
    assert.deepEqual(log.stops, [log.starts[0].reader])
  })
}
