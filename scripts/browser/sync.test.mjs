import assert from 'node:assert/strict'
import { test } from 'node:test'
import { player } from './playback.mjs'
import { server } from './fixtures.mjs'
import { movie, respond } from './catalog.mjs'

await test('without playback sync an eligible MP4 resumes on legacy HLS without requesting grants', async t => {
  const { page, item } = await player(t)
  await respond(page, 'items/m/technical-info', {
    probe_state: 'ok', source_hdr: false, high_bit_depth: false, audio_tracks: [{ codec: 'aac', channels: 2 }],
    summary: { container: 'mp4', video_codec: 'h264', video_profile: 'High', video_pix_fmt: 'yuv420p',
      resolution_width: 160, resolution_height: 90, video_frame_rate: 5, duration_seconds: 120 },
  })
  const grants = []
  page.on('request', request => { if (request.url().includes('playback-grants')) grants.push(request.url()) })
  const stream = page.waitForRequest(`${item}/hls?*`)
  await page.keyboard.press('Enter')
  assert.match((await stream).url(), /start_seconds=45/)
  assert.doesNotMatch((await stream).url(), /playback_sync/)
  assert.deepEqual(grants, [])
})

for (const outcome of ['duplicate', 'conflict']) {
  await test(`lost save acknowledgement: reconcile ${outcome} before sending a newer position`, async t => {
    const { page, item } = await player(t)
    const writes = []
    const snapshot = { viewer_id: 'viewer', version: 1, transport_read_only: true, revision: 3, outcome: 'current',
      state: { position_seconds: 45, duration_seconds: 120, completed: false } }
    await page.route(`${item}/playback-sync`, route => {
      const request = route.request()
      if (request.method() === 'GET') return route.fulfill({ json: snapshot })
      if (request.method() === 'POST') return route.fulfill({ json: { ...snapshot, launch_id: 'first' } })
      writes.push(request.postDataJSON())
      if (writes.length === 1) return route.abort('connectionreset')
      return route.fulfill({ json: { ...snapshot, revision: 2 + writes.length,
        outcome: writes.length === 2 ? outcome : 'applied' } })
    })
    await page.reload()
    await page.getByText('Resume', { exact: true }).click()
    await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .5)
    await page.keyboard.press('Space')
    const warning = page.getByText('Could not save your position.')
    await warning.waitFor()
    await page.keyboard.press('Space')
    await page.waitForFunction(() => globalThis.document.querySelector('video').currentTime > 1.5)
    await page.keyboard.press('Space')
    if (outcome === 'duplicate') await warning.waitFor({ state: 'hidden' })
    await page.keyboard.press('Escape')
    await page.locator('[data-key=play]:focus').waitFor()
    assert.deepEqual(writes[1], writes[0])
    assert.equal(writes.length, outcome === 'duplicate' ? 3 : 2)
    if (outcome === 'duplicate') {
      assert.equal(writes[2].base_revision, 4)
      assert.notEqual(writes[2].mutation_id, writes[1].mutation_id)
      assert.ok(writes[2].position_seconds > writes[1].position_seconds)
    }
  })
}

await test('Back retries a failed paused save with the same revision and mutation', async t => {
  const { page, item } = await player(t)
  const writes = []
  const snapshot = { viewer_id: 'viewer', version: 1, transport_read_only: true, revision: 3, outcome: 'current',
    state: { position_seconds: 45, duration_seconds: 120, completed: false } }
  await page.route(`${item}/playback-sync`, route => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: snapshot })
    if (request.method() === 'POST') return route.fulfill({ json: { ...snapshot, launch_id: 'first' } })
    writes.push(request.postDataJSON())
    if (writes.length === 1) return route.fulfill({ status: 503 })
    return route.fulfill({ json: { ...snapshot, revision: 4, outcome: 'duplicate' } })
  })
  await page.reload()
  await page.getByText('Resume', { exact: true }).click()
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .5)
  await page.keyboard.press('Space')
  await page.getByText('Could not save your position.').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[data-key=play]:focus').waitFor()
  assert.equal(writes.length, 2)
  assert.deepEqual(writes[1], writes[0])
})

await test('Back during episode discovery cancels the launch before it can replace another writer', async t => {
  const { page } = await player(t)
  const pending = Promise.withResolvers()
  const methods = []
  await page.route(`${server}/api/v1/items/n/playback-sync`, route => {
    methods.push(route.request().method())
    if (route.request().method() === 'GET') return pending.resolve(route)
    return route.fulfill({ status: 403 })
  })
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  await page.getByText('Next episode').click()
  const route = await pending.promise
  await page.keyboard.press('Escape')
  await page.locator('article').waitFor()
  const finished = page.waitForEvent('requestfinished', request => request === route.request())
  await route.fulfill({ json: { viewer_id: 'viewer', version: 1, transport_read_only: true,
    revision: 6, outcome: 'current', state: null } })
  await finished
  await page.getByText('Details', { exact: true }).click()
  assert.deepEqual(methods, ['GET'])
})

await test('a first title returning 404 does not disable sync for the next episode', async t => {
  const { page, log } = await player(t)
  const next = `${server}/api/v1/items/n`
  const methods = []
  await page.route(`${next}/playback-sync`, route => {
    methods.push(route.request().method())
    return route.fulfill({ json: { viewer_id: 'viewer', version: 1, transport_read_only: true,
      revision: 6, outcome: 'current', launch_id: 'episode', state: {
        position_seconds: 12, duration_seconds: 120, completed: false,
      } } })
  })
  await page.keyboard.press('Enter')
  await page.getByText('Pause', { exact: true }).waitFor()
  const started = page.waitForRequest(request => request.url().startsWith(`${next}/hls?`))
  await page.getByText('Next episode').click()
  const stream = await started
  assert.equal(log.starts[0].start_seconds, 45)
  assert.deepEqual(methods, ['GET', 'POST'])
  assert.match(stream.url(), /start_seconds=12&playback_sync=true/)
})

await test('clearing progress confirms with Cancel focused and fences the observed viewer and revision', async t => {
  const { page, item } = await player(t)
  await respond(page, 'items/m', movie({ position_seconds: 45, duration_seconds: 120 }))
  const writes = []
  const snapshot = { viewer_id: 'viewer', version: 1, transport_read_only: true, revision: 3, outcome: 'current',
    state: { position_seconds: 45, duration_seconds: 120, completed: false } }
  await page.route(`${item}/playback-sync`, route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: snapshot })
    writes.push(route.request().postDataJSON())
    return route.fulfill({ json: { ...snapshot, revision: 4, outcome: 'applied', state: null } })
  })
  await page.reload()
  await page.getByText('Details', { exact: true }).click()
  await page.locator('[data-key=clear]').click()
  await page.locator('dialog button:focus').filter({ hasText: 'Cancel' }).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[data-key=clear]:focus').waitFor()
  assert.equal(writes.length, 0)
  for (const key of ['Enter', 'ArrowRight', 'Enter']) await page.keyboard.press(key)
  await page.locator('[data-key=play]:focus').filter({ hasText: 'Play' }).waitFor()
  assert.equal(await page.locator('.detail progress').count(), 0)
  assert.equal(writes.length, 1)
  assert.equal(writes[0].intent, 'reset')
  assert.equal(writes[0].base_revision, 3)
  assert.equal(writes[0].expected_viewer, 'viewer')
})

await test('one sync launch spans seeks, advances revisions and stops saving on conflict', async t => {
  const { page, item } = await player(t)
  const requests = []
  const writes = []
  const streams = []
  const snapshot = { viewer_id: 'viewer', version: 1, transport_read_only: true, revision: 3, outcome: 'current',
    state: { position_seconds: 45, duration_seconds: 120, completed: false } }
  await page.route(`${item}/playback-sync`, route => {
    const request = route.request()
    requests.push(request.method())
    if (request.method() === 'GET') return route.fulfill({ json: snapshot })
    if (request.method() === 'POST') return route.fulfill({ json: { ...snapshot, launch_id: 'first' } })
    writes.push(request.postDataJSON())
    return route.fulfill({ json: { ...snapshot, revision: 3 + writes.length, outcome: writes.length === 1 ? 'applied' : 'conflict' } })
  })
  await page.route(`${item}/hls?*`, route => {
    streams.push(route.request().url())
    return route.fallback()
  })
  await page.reload()
  await page.getByText('Resume', { exact: true }).waitFor()
  await page.keyboard.press('Enter')
  const advance = async () => {
    await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .5)
    await page.keyboard.press('Space')
  }
  await advance()
  const replacement = page.waitForRequest('**/session-2/master.m3u8')
  await page.getByRole('button', { name: 'Forward 10 seconds' }).click()
  await replacement
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await page.getByText('Pause', { exact: true }).waitFor()
  await advance()
  await page.getByRole('alert').waitFor()
  await page.keyboard.press('Space')
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > 1)
  await page.keyboard.press('Escape')
  await page.locator('[data-key=play]:focus').waitFor()
  assert.deepEqual(requests.filter(method => method !== 'GET'), ['POST', 'PUT', 'PUT'])
  assert.deepEqual(writes.map(w => w.base_revision), [3, 4])
  assert.notEqual(writes[0].mutation_id, writes[1].mutation_id)
  assert.ok(writes.every(w => w.expected_viewer === 'viewer' && w.launch_id === 'first' && w.intent === 'progress'))
  assert.equal(streams.length, 2)
  assert.ok(streams.every(url => url.includes('playback_sync=true')))
})
