import assert from 'node:assert/strict'
import { test } from 'node:test'
import { player } from './playback.mjs'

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
