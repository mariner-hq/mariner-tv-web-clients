import assert from 'node:assert/strict'
import { test } from 'node:test'
import { player } from './playback.mjs'

function visibility(page, hidden) {
  return page.evaluate(value => {
    Object.defineProperty(globalThis.document, 'hidden', { configurable: true, value })
    globalThis.document.dispatchEvent(new globalThis.Event('visibilitychange'))
    if (!value) globalThis.dispatchEvent(new globalThis.Event('pageshow'))
  }, hidden)
}

await test('paused solo playback keeps its reader alive across the LG idle interval and stops on Back', async t => {
  const { page, log } = await player(t)
  await page.clock.install()
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  const master = '**/session-1/master.m3u8'
  let polls = 0
  await page.route(master, route => {
    assert.equal(route.request().headers().authorization, 'Bearer test-token')
    polls++
    return polls === 2 ? route.fulfill({ status: 503 }) : route.fallback()
  })
  await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('blur')))
  for (let i = 0; i < 7; i++) {
    const response = page.waitForResponse(master)
    await page.clock.fastForward(30000)
    await response
  }
  await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('focus')))
  await page.keyboard.press('Space')
  await page.waitForFunction(() => globalThis.document.querySelector('video').currentTime > .3)
  assert.equal(log.starts.length, 1)
  await page.keyboard.press('Escape')
  await page.locator('[data-key=play]:focus').waitFor()
  await page.clock.fastForward(60000)
  assert.equal(polls, 7)
})

await test('a decoder lost during sleep returns paused at the exact position under the same launch', async t => {
  const { page, log, item } = await player(t)
  let launches = 0
  const snapshot = { viewer_id: 'viewer', version: 1, transport_read_only: true, revision: 3, outcome: 'current',
    state: { position_seconds: 45, duration_seconds: 120, completed: false } }
  await page.route(`${item}/playback-sync`, route => {
    const method = route.request().method()
    if (method === 'POST') launches++
    return route.fulfill({ json: { ...snapshot, launch_id: 'first', outcome: method === 'PUT' ? 'applied' : 'current' } })
  })
  await page.reload()
  await page.getByText('Resume', { exact: true }).click()
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .4)
  await visibility(page, true)
  const video = page.locator('video')
  const at = await video.evaluate(media => {
    const time = media.currentTime
    media.removeAttribute('src')
    media.load()
    return time
  })
  assert.equal(log.starts.length, 1)
  const replacement = page.waitForRequest('**/session-2/master.m3u8')
  await visibility(page, false)
  await replacement
  await page.waitForFunction(() => globalThis.document.querySelector('video').readyState >= 3)
  assert.equal(await video.evaluate(media => media.paused && !media.autoplay), true)
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 45 + at])
  assert.deepEqual(log.stops, [log.starts[0].reader])
  assert.equal(launches, 1)
})

await test('LG screensaver blurs a paused player without hiding it and loses the decoder', async t => {
  const { page, log } = await player(t)
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  const video = page.locator('video')
  const at = await video.evaluate(media => {
    const time = media.currentTime
    globalThis.dispatchEvent(new globalThis.Event('blur'))
    media.removeAttribute('src')
    media.load()
    return time
  })
  assert.equal(log.starts.length, 1)
  const next = page.waitForRequest('**/session-2/master.m3u8')
  await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('focus')))
  await next
  await page.waitForFunction(() => globalThis.document.querySelector('video').readyState >= 3)
  assert.equal(await video.evaluate(media => media.paused && !media.autoplay), true)
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 45 + at])
})

await test('a system overlay taking focus during playback keeps the movie running', async t => {
  const { page, log } = await player(t)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .4)
  await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('blur')))
  await page.waitForFunction(() => globalThis.document.querySelector('video').currentTime > .8)
  await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('focus')))
  assert.equal(log.starts.length, 1)
})

await test('healthy wake keeps the paused reader; a late media error preserves a buffered seek', async t => {
  const { page, log } = await player(t)
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  const video = page.locator('video')
  await video.evaluate(media => { media.currentTime = 2.375 })
  await page.waitForFunction(() => !globalThis.document.querySelector('video').seeking)
  await visibility(page, true)
  await visibility(page, false)
  assert.equal(await video.evaluate(media => media.paused && !media.autoplay), true)
  assert.equal(log.starts.length, 1)
  const replacement = page.waitForRequest('**/session-2/master.m3u8')
  await video.dispatchEvent('error')
  await replacement
  await page.waitForFunction(() => globalThis.document.querySelector('video').readyState >= 3)
  assert.equal(await video.evaluate(media => media.paused && !media.autoplay), true)
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 47.375])
})

await test('an expired playlist reported after pageshow keeps the pending seek paused', async t => {
  const { page, log } = await player(t)
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).click()
  const pending = Promise.withResolvers()
  await page.route('**/session-2/master.m3u8', pending.resolve)
  await page.getByText('Skip intro').click()
  const playlist = await pending.promise
  await page.evaluate(() => {
    globalThis.dispatchEvent(new globalThis.Event('pagehide'))
    globalThis.dispatchEvent(new globalThis.Event('pageshow'))
  })
  await playlist.fulfill({ status: 403 })
  await page.waitForFunction(() => globalThis.document.querySelector('video').readyState >= 3)
  assert.equal(await page.locator('video').evaluate(video => video.paused), true)
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 60, 60])
  assert.ok(log.saves.every(save => save.position_seconds < 60))
})

await test('no failure card during sleep and one Play while reconnecting is enough', async t => {
  const { page } = await player(t)
  const pending = Promise.withResolvers()
  const next = Promise.withResolvers()
  await page.route('**/session-1/master.m3u8', pending.resolve)
  await page.route('**/session-2/master.m3u8', next.resolve)
  await page.keyboard.press('Enter')
  const playlist = await pending.promise
  await visibility(page, true)
  const released = page.waitForRequest(request => request.method() === 'DELETE')
  await playlist.fulfill({ status: 403 })
  await released
  assert.equal(await page.locator('.solo-status[role=alert]').count(), 0)
  await visibility(page, false)
  const replacement = await next.promise
  await page.locator('video').dispatchEvent('keydown', { keyCode: 415 })
  await replacement.fallback()
  await page.waitForFunction(() => globalThis.document.querySelector('video').currentTime > .2)
})

await test('a playlist failure while hidden gets one wake attempt, then manual Retry', async t => {
  const { page, log } = await player(t)
  const pending = Promise.withResolvers()
  await page.route('**/session-1/master.m3u8', pending.resolve)
  await page.route('**/session-2/master.m3u8', route => route.fulfill({ status: 403 }))
  await page.keyboard.press('Enter')
  const playlist = await pending.promise
  await visibility(page, true)
  const released = page.waitForRequest(request => request.method() === 'DELETE')
  await playlist.fulfill({ status: 403 })
  await released
  assert.equal(log.starts.length, 1)
  const replacement = page.waitForRequest('**/session-2/master.m3u8')
  await visibility(page, false)
  await replacement
  await visibility(page, false)
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.waitForFunction(() => globalThis.document.querySelector('video').readyState >= 3)
  assert.equal(await page.locator('video').evaluate(video => video.paused), true)
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 45, 45])
})
