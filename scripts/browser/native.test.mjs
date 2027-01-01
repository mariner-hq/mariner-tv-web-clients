import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { URL } from 'node:url'
import { respond } from './catalog.mjs'
import { server } from './fixtures.mjs'
import { provide } from './grants.mjs'
import { pausedAt, player } from './playback.mjs'

const movie = readFileSync(new URL('./native.bin', import.meta.url))
const firstFragment = movie.subarray(0, movie.indexOf('moof', movie.indexOf('moof') + 4) - 4)
const url = `${server}/api/v1/items/m/playback-stream?grant=secret&start_seconds=`

async function setup(t, container = 'mp4', behavior = 'play', platform = 'browser') {
  const { page, log, item } = await player(t, 120, platform)
  if (behavior.startsWith('renew')) await page.clock.install()
  const writes = []
  let launches = 0
  const snapshot = { viewer_id: 'viewer', version: 1, transport_read_only: true, revision: 3, outcome: 'current',
    state: { position_seconds: 45, duration_seconds: 60, completed: false } }
  await page.route(`${item}/playback-sync`, route => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: snapshot })
    if (request.method() === 'POST') {
      launches++
      return route.fulfill({ json: { ...snapshot, launch_id: 'native' } })
    }
    writes.push(request.postDataJSON())
    return route.fulfill({ json: { ...snapshot, revision: 3 + writes.length, outcome: 'applied' } })
  })
  await respond(page, 'items/m/technical-info', {
    probe_state: 'ok', source_hdr: false, high_bit_depth: false, audio_tracks: [{ codec: 'aac', channels: 2 }],
    summary: { container, video_codec: 'h264', video_profile: 'High', video_pix_fmt: 'yuv420p',
      resolution_width: 160, resolution_height: 90, video_frame_rate: 5, duration_seconds: container === 'mp4' ? 60 : 105 },
  })
  const reads = []
  let probed = false
  await page.route(`${item}/playback-stream?*`, route => {
    const request = route.request()
    const { range, authorization } = request.headers()
    assert.equal(authorization, undefined)
    if (request.method() === 'HEAD') {
      probed = true
      return route.fulfill({ status: { denied: 404, expired: 401, reject: 422 }[behavior] ?? 200,
        headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Accept-Ranges',
          'accept-ranges': behavior === 'growing' ? 'none' : 'bytes' } })
    }
    assert.match(range, /^bytes=\d+-/)
    reads.push(request.url())
    if (behavior === 'reject') return route.fulfill({ status: 415 })
    if (container === 'avi' && !probed) {
      return route.fulfill({ status: 200, contentType: 'video/mp4', body: firstFragment,
        headers: { 'access-control-allow-origin': '*', 'accept-ranges': 'none' } })
    }
    const start = Number(/^bytes=(\d+)-/.exec(range)?.[1] ?? 0)
    return route.fulfill({ status: 206, contentType: 'video/mp4', body: movie.subarray(start), headers: {
      'access-control-allow-origin': '*', 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${movie.length - 1}/${movie.length}`,
    } })
  })
  await provide(page, behavior, item, url)
  await page.keyboard.press('Enter')
  return { page, log, reads, video: page.locator('video'), writes, launches: () => launches }
}

await test('native MP4 resumes, seeks and falls back once at the paused playhead', async t => {
  const { page, video, reads, log, launches, writes } = await setup(t, 'mp4', 'play', 'webos')
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > 45.1)
  await page.keyboard.press('Space')
  assert.deepEqual(await page.evaluate(() => globalThis.calls), [
    { container: 'mp4', mode: 'direct', video_codec: 'h264', audio_codec: 'aac', start_seconds: 0 },
  ])
  assert.equal(log.starts.length, 0)
  assert.ok(reads.length)
  const before = await video.evaluate(v => v.currentTime)
  await page.getByText('Subtitles: Off').click()
  await page.getByRole('button', { name: 'en', exact: true }).click()
  await page.getByText('Subtitles: en').waitFor()
  await page.getByRole('button', { name: 'Rewind 10 seconds' }).click()
  await pausedAt(page, before - 10)
  const clip = page.waitForRequest('**/session-1/low/clip.ts')
  await video.dispatchEvent('error')
  await clip
  await pausedAt(page, before - 10)
  await page.getByText('Subtitles: en').waitFor()
  assert.equal(log.starts.length, 1)
  assert.equal(await page.evaluate(() => globalThis.calls.length), 1)
  assert.equal(launches(), 1)
  assert.ok(writes.length && writes.every(write => write.launch_id === 'native' && write.position_seconds > 34))
  assert.equal(new Set(writes.map(write => write.position_seconds)).size, writes.length)
})

for (const behavior of ['play', 'growing']) {
  await test(`remux ${behavior}: unbuffered seek rechecks finalization and preserves pause`, async t => {
    const { page, log, video, reads } = await setup(t, 'avi', behavior, 'tizen')
    await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .1)
    await page.keyboard.press('Space')
    assert.deepEqual(await page.evaluate(() => globalThis.calls), [
      { container: 'mp4', mode: 'remux', video_codec: 'h264', audio_codec: 'aac', start_seconds: 45 },
    ])
    assert.ok(await video.evaluate(v => v.buffered.end(0) < 15))
    await page.getByText('Skip intro').click()
    await pausedAt(page, 60)
    assert.equal(reads.at(-1), url + (behavior === 'play' ? 45 : 60))
    assert.deepEqual(log.starts, [])
  })
}

for (const behavior of ['reject', 'legacy', 'unsupported']) await test(`native ${behavior} falls back once`, async t => {
  const { page, log } = await setup(t, 'mp4', behavior)
  await page.waitForFunction(() => {
    const v = globalThis.document.querySelector('video')
    return v?.currentSrc.startsWith('blob:') && v.currentTime > .2
  })
  assert.deepEqual(log.starts.map(entry => entry.start_seconds), [45])
  assert.equal(await page.locator('.solo-status[role=alert]').count(), 0)
})

for (const behavior of ['denied', 'foreign', 'expired']) {
  await test(`native ${behavior}: stop on denial and allow at most one fresh grant`, async t => {
    const { page, video, log, launches } = await setup(t, 'mp4', behavior)
    const attempts = behavior === 'expired' ? 2 : 1
    for (let i = 1; behavior !== 'foreign' && i <= attempts; i++) {
      await page.waitForFunction(n => globalThis.calls.length === n && globalThis.document.querySelector('video').readyState >= 3, i)
      await video.dispatchEvent('error')
    }
    await page.locator('.solo-status[role=alert]').waitFor()
    await page.waitForFunction(n => globalThis.revoked === n, attempts)
    assert.equal(launches(), 1)
    assert.deepEqual(log.starts, [])
  })
}

await test('Back during native authorization cancels attachment and fallback', async t => {
  const { page, log, reads } = await setup(t, 'mp4', 'defer')
  await page.waitForFunction(() => !!globalThis.grant)
  await page.keyboard.press('Escape')
  await page.locator('#viewer').waitFor()
  await page.evaluate(() => globalThis.grant())
  await page.waitForFunction(() => globalThis.revoked === 1)
  assert.deepEqual(reads, [])
  assert.deepEqual(log.starts, [])
})

await test('renewal keeps a paused URL stable, follows new timing and stops on Back', async t => {
  const { page, reads } = await setup(t, 'mp4', 'renew')
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > 45.1)
  await page.keyboard.press('Space')
  const renewed = page.waitForResponse('**/handle/renew')
  await page.clock.fastForward(300000)
  await (await renewed).finished()
  await page.waitForFunction(() => globalThis.renewals === 1)
  await page.clock.fastForward(60000)
  await page.waitForFunction(() => globalThis.renewals === 2)
  assert.equal(reads.length, 1)
  await page.keyboard.press('Escape')
  await page.locator('#viewer').waitFor()
  await page.waitForFunction(() => globalThis.revoked === 1)
  await page.clock.fastForward(60000)
  assert.deepEqual(await page.evaluate(() => [globalThis.revoked, globalThis.renewals]), [1, 2])
})

await test('renewal 401 replaces the grant while paused without signing out or launching twice', async t => {
  const { page, log, launches } = await setup(t, 'mp4', 'renew401')
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > 45.1)
  await page.keyboard.press('Space')
  const at = await page.locator('video').evaluate(v => v.currentTime)
  await page.clock.fastForward(300000)
  await page.waitForFunction(() => globalThis.calls.length === 2 && globalThis.revoked === 1)
  await pausedAt(page, at)
  assert.equal(launches(), 1)
  assert.deepEqual(log.starts, [])
})

await test('an unexpectedly short native remux continues on HLS without finishing the movie', async t => {
  const { page, log, launches, writes } = await setup(t, 'avi')
  await page.waitForFunction(() => {
    const v = globalThis.document.querySelector('video')
    return v?.currentSrc.startsWith('blob:') && v.currentTime > .2
  }, undefined, { timeout: 8000 })
  assert.equal(launches(), 1)
  assert.equal(log.starts.length, 1)
  assert.ok(log.starts[0].start_seconds > 46 && log.starts[0].start_seconds < 48)
  assert.ok(writes.every(write => write.position_seconds < 48))
})

await test('a stalled native grant falls back once and a late grant cannot steal the HLS reader', async t => {
  const { page, log, reads, launches } = await setup(t, 'mp4', 'defer')
  await page.waitForFunction(() => !!globalThis.grant)
  await page.locator('video').dispatchEvent('keydown', { keyCode: 19 })
  await page.waitForRequest('**/session-1/low/clip.ts', { timeout: 11000 })
  await page.evaluate(() => globalThis.grant())
  await pausedAt(page, 45)
  assert.equal(launches(), 1)
  assert.deepEqual(reads, [])
  assert.equal(log.starts.length, 1)
})
