import assert from 'node:assert/strict'
import { test } from 'node:test'
import { player } from './playback.mjs'
import { movie, respond } from './catalog.mjs'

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
  await page.getByRole('button', { name: 'Forward 10 seconds' }).click()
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
