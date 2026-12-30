import assert from 'node:assert/strict'
import { test } from 'node:test'
import { player } from './playback.mjs'

for (const interruption of ['pagehide', 'MediaPause']) {
  await test(`${interruption} before the playlist arrives prevents late autoplay`, async t => {
    const { page, log } = await player(t)
    const pending = Promise.withResolvers()
    await page.route('**/session-1/master.m3u8', pending.resolve)
    await page.keyboard.press('Enter')
    const playlist = await pending.promise
    if (interruption === 'pagehide') await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('pagehide')))
    else await page.locator('video').dispatchEvent('keydown', { keyCode: 19 })
    await playlist.fallback()
    await page.waitForFunction(() => globalThis.document.querySelector('video').readyState >= 3)
    assert.equal(await page.locator('video').evaluate(video => video.paused), true)
    assert.equal(log.saves.length, 0)
    await page.keyboard.press('Space')
    await page.getByText('Pause', { exact: true }).waitFor()
    assert.equal(log.starts.length, 1)
  })
}

await test('retry after a failed far seek keeps the requested position without saving unwatched time', async t => {
  const { page, item, log } = await player(t)
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  await page.route(`${item}/hls?*`, route => route.fulfill({ status: 503 }), { times: 1 })
  await page.getByText('Skip intro').click()
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 60])
  assert.ok(log.saves.every(save => save.position_seconds < 60))
})
