import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pausedAt, player } from './playback.mjs'

await test('paused scrubbing across readers and within the buffer waits for Play', async t => {
  const { page, log } = await player(t)
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  for (const key of ['ArrowUp', 'Home', 'ArrowRight', 'Enter']) await page.keyboard.press(key)
  await pausedAt(page, 1)
  for (const key of ['ArrowUp', 'ArrowRight', 'Enter']) await page.keyboard.press(key)
  await pausedAt(page, 2)
  assert.equal(log.starts.length, 2)
  await page.locator('video').dispatchEvent('keydown', { keyCode: 417 })
  await pausedAt(page, 12)
  await page.locator('video').dispatchEvent('keydown', { keyCode: 412 })
  await pausedAt(page, 2)
  await page.keyboard.press('Space')
  await page.waitForFunction(() => globalThis.document.querySelector('video').currentTime > .2)
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 1, 12, 2])
})

await test('a stalled segment after a seek shows buffering and offers recovery at the seek target', async t => {
  const { page, log } = await player(t)
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  const clip = '**/session-2/low/clip.ts'
  const pending = page.waitForRequest(clip)
  await page.route(clip, () => undefined)
  await page.getByText('Skip intro').click()
  await pending
  await page.getByRole('status').getByText('Buffering…').waitFor()
  const retry = page.getByRole('button', { name: 'Try again' })
  await retry.waitFor({ timeout: 10000 })
  await retry.click()
  await pausedAt(page, 60)
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 60, 60])
  assert.deepEqual(log.stops, log.starts.slice(0, 2).map(entry => entry.reader))
})

for (const interruption of ['pagehide', 'MediaPause', 'MediaPlayPause']) {
  await test(`${interruption} before the playlist arrives prevents late autoplay`, async t => {
    const { page, log } = await player(t)
    const pending = Promise.withResolvers()
    await page.route('**/session-1/master.m3u8', pending.resolve)
    await page.keyboard.press('Enter')
    const playlist = await pending.promise
    if (interruption === 'pagehide') await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('pagehide')))
    else await page.locator('video').dispatchEvent('keydown', { keyCode: interruption === 'MediaPause' ? 19 : 10252 })
    assert.equal(await page.locator('video').evaluate(video => video.autoplay), false)
    await playlist.fallback()
    await page.waitForFunction(() => globalThis.document.querySelector('video').readyState >= 3)
    assert.equal(await page.locator('video').evaluate(video => video.paused), true)
    assert.equal(log.saves.length, 0)
    await page.keyboard.press('Space')
    await page.getByText('Pause', { exact: true }).waitFor()
    assert.equal(log.starts.length, 1)
  })
}

await test('MediaPause during a pending launch survives a failed playlist and Retry', async t => {
  const { page, log } = await player(t)
  const pending = Promise.withResolvers()
  await page.route('**/session-1/master.m3u8', pending.resolve)
  await page.keyboard.press('Enter')
  const playlist = await pending.promise
  await page.locator('video').dispatchEvent('keydown', { keyCode: 19 })
  await playlist.fulfill({ status: 403 })
  await page.getByRole('button', { name: 'Try again' }).click()
  await pausedAt(page, 45)
  assert.deepEqual(log.saves, [])
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 45])
})

await test('retry after a failed far seek keeps the requested position without saving unwatched time', async t => {
  const { page, item, log } = await player(t)
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  await page.route(`${item}/hls?*`, route => route.fulfill({ status: 503 }), { times: 1 })
  await page.getByText('Skip intro').click()
  await page.getByRole('button', { name: 'Try again' }).click()
  await pausedAt(page, 60)
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 60])
  assert.ok(log.saves.every(save => save.position_seconds < 60))
})
