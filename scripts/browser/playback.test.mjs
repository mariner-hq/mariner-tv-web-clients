import assert from 'node:assert/strict'
import { test } from 'node:test'
import { finish, nextEpisode, pausedAt, player } from './playback.mjs'
import { server } from './fixtures.mjs'

await test('without AbortController a late playlist cannot restart playback after Back', async t => {
  const { page, log } = await player(t)
  await page.evaluate(() => { globalThis.AbortController = undefined })
  const pending = Promise.withResolvers()
  await page.route(`${server}/api/v1/hls/session-1/master.m3u8`, pending.resolve)
  await page.keyboard.press('Enter')
  const route = await pending.promise
  await page.keyboard.press('Escape')
  await page.locator('[data-key=play]:focus').waitFor()
  await route.fallback()
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.deepEqual(log.stops, [log.starts[0].reader])
  assert.equal(log.starts.length, 2)
})

for (const asset of ['master.m3u8', 'low/playlist.m3u8', 'low/clip.ts']) {
  await test(`Back cancels an outstanding ${asset} download`, async t => {
    const { page, log } = await player(t)
    const url = `${server}/api/v1/hls/session-1/${asset}`
    const pending = page.waitForRequest(url)
    await page.route(url, () => undefined)
    await page.keyboard.press('Enter')
    const download = await pending
    const canceled = page.waitForEvent('requestfailed', request => request === download)
    await page.keyboard.press('Escape')
    await canceled
    await page.locator('[data-key=play]:focus').waitFor()
    assert.deepEqual(log.stops, [log.starts[0].reader])
  })
}

await test('next episode releases the first stream and loads the next viewer position', async t => {
  const { page, item, log } = await player(t)
  await nextEpisode(page)
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  const started = page.waitForRequest(request => request.url().includes('/items/n/hls?'))
  await page.getByText('Next episode').click()
  assert.match((await started).url(), /start_seconds=12$/)
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.deepEqual(log.stops, [log.starts[0].reader])
  assert.equal(await page.locator('h1').innerText(), 'Night Sky')
  const restored = page.waitForResponse(response => response.url() === `${item}/playback-state`)
  await page.keyboard.press('Escape')
  await restored
})

await test('remote scrubbing previews without starting another stream until Select', async t => {
  const { page, log } = await player(t)
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  await page.keyboard.press('ArrowUp')
  await page.locator('input[type=range]:focus').waitFor()
  await page.getByText(/Choose a position/).waitFor()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.getByRole('slider').inputValue(), '1')
  assert.equal(log.starts.length, 1)
  const seek = page.waitForRequest(request => request.url().endsWith('start_seconds=1'))
  await page.keyboard.press('Enter')
  await seek
  await page.keyboard.press('Escape')
})

await test('a short rounding gap between playlist and title produces one terminal save', async t => {
  const { page, log } = await finish(t, false, 50.8)
  await page.getByText('Finished', { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[data-key=play]:focus').waitFor()
  assert.deepEqual(log.saves, [{ position_seconds: 50.8, duration_seconds: 50.8 }])
})

await test('confirmed autoplay counts down before opening the next episode', async t => {
  const { page, log } = await finish(t, true)
  await nextEpisode(page)
  await page.getByText(/Starts in 1 s/).waitFor()
  await page.getByRole('heading', { name: 'Night Sky', exact: true }).waitFor()
  assert.equal(log.saves.at(-1).position_seconds, 50)
  await page.keyboard.press('Escape')
})

await test('the combined Play/Pause remote key cancels the next episode countdown', async t => {
  const { page } = await finish(t, true)
  const cancel = page.getByRole('button', { name: 'Cancel autoplay' })
  await cancel.waitFor()
  await cancel.dispatchEvent('keydown', { keyCode: 10252 })
  await page.locator('.finish button:focus').filter({ hasText: 'Next episode' }).waitFor()
  assert.equal(await cancel.count(), 0)
})

await test('Back cancels autoplay and keeps restart reachable', async t => {
  const { page, log } = await finish(t, true)
  await page.getByRole('button', { name: 'Cancel autoplay' }).waitFor()
  assert.equal(await page.locator('.finish button:focus').innerText(), 'Cancel autoplay')
  await page.keyboard.press('Escape')
  await page.getByText('Cancel autoplay').waitFor({ state: 'detached' })
  assert.equal(await page.locator('.finish button:focus').innerText(), 'Next episode')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.equal(log.starts.at(-1).start_seconds, 0)
  await page.keyboard.press('Escape')
})

for (const enabled of [false, undefined]) {
  await test(`autoplay ${String(enabled)} leaves a manual offer`, async t => {
    const { page } = await finish(t, enabled)
    await page.getByText('Finished', { exact: true }).waitFor()
    assert.equal(await page.locator('.finish button:focus').innerText(), 'Next episode')
    await page.keyboard.press('Escape')
  })
}

await test('a truncated playlist keeps actual progress and focuses retry', async t => {
  const { page, log } = await finish(t, true, 120)
  await page.getByText('Try again', { exact: true }).waitFor()
  assert.equal(await page.locator('.hud button:focus').innerText(), 'Try again')
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.ok(log.saves.length && log.saves.every(save => save.position_seconds < 51))
  assert.ok(log.starts.at(-1).start_seconds >= 49)
  await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event('pagehide')))
  await page.getByText('Play', { exact: true }).waitFor()
  await page.keyboard.press('Escape')
})

await test('leaving before startup still detaches a late HLS reader', async t => {
  const { page, item, log } = await player(t)
  const { promise, resolve } = Promise.withResolvers()
  await page.route(`${item}/hls?*`, resolve)
  await page.keyboard.press('Enter')
  const late = await promise
  await page.keyboard.press('Escape')
  await page.getByText('Resume', { exact: true }).waitFor()
  const closed = page.waitForResponse(response => response.request().method() === 'DELETE')
  await late.fulfill({ json: { session_id: 'late', start_seconds: 45, duration_seconds: 120,
    master_playlist_url: '/api/v1/hls/late/master.m3u8' } })
  await closed
  assert.equal(log.stops.length, 1)
  assert.equal(log.saves.length, 0)
  assert.equal(await page.locator('video').count(), 0)
})

await test('resume decodes HLS, offsets captions, saves on Back and releases only this reader', async t => {
  const { page, log } = await player(t)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > 0.4)
  assert.equal(await page.locator('video').evaluate(video => video.videoWidth), 160)
  await page.getByText('Subtitles: Off').click()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => globalThis.document.querySelector('video').textTracks[0]?.activeCues?.[0]?.text === 'Hello')
  assert.equal(log.starts[0].start_seconds, 45)
  await page.keyboard.press('Escape')
  await page.locator('[data-key=play]:focus').waitFor()
  assert.ok(log.saves.at(-1).position_seconds > 45)
  assert.equal(log.saves.at(-1).duration_seconds, 120)
  assert.ok(log.starts[0].reader)
  assert.deepEqual(log.stops, [log.starts[0].reader])
})

await test('pause, skip intro and restart use the full timeline', async t => {
  const { page, log } = await player(t)
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  await page.keyboard.press('Space')
  await page.getByText('Play', { exact: true }).waitFor()
  await page.getByText('Skip intro').click()
  await pausedAt(page, 60)
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45, 60])
  await page.keyboard.press('Escape')
  await page.getByText('Start over').click()
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.equal(log.starts.at(-1).start_seconds, 0)
  await page.getByText('Stop').click()
  await page.locator('[data-key=restart]:focus').waitFor()
})

await test('an external playlist cannot receive a token; retry waits for the server to warm up', async t => {
  const { page, log, item } = await player(t)
  const outside = []
  page.on('request', request => { if (request.url().includes('other.example')) outside.push(request.url()) })
  await page.route(`${item}/hls?*`, route => route.fulfill({ json: {
    session_id: 'bad', start_seconds: 45, duration_seconds: 120,
    master_playlist_url: 'https://other.example/api/v1/hls/bad/master.m3u8',
  } }), { times: 1 })
  await page.route(`${server}/api/v1/hls/session-1/master.m3u8`, route => route.fulfill({ status: 404 }), { times: 1 })
  await page.keyboard.press('Enter')
  await page.getByText('Try again', { exact: true }).click()
  await page.getByText('Pause', { exact: true }).waitFor()
  assert.equal(log.stops.length, 1)
  assert.deepEqual(outside, [])
  await page.keyboard.press('Escape')
})
