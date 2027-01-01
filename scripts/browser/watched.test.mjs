import assert from 'node:assert/strict'
import { test } from 'node:test'
import { movie, respond } from './catalog.mjs'
import { player } from './playback.mjs'

await test('manual watched and unwatched use the last receipt, even without prior history or a known duration', async t => {
  const { page, item, log } = await player(t)
  await respond(page, 'items/m', movie())
  const writes = []
  await page.route(`${item}/playback-sync`, route => {
    const snapshot = { viewer_id: 'viewer', version: 1, transport_read_only: true, revision: 0, outcome: 'current', state: null }
    if (route.request().method() === 'GET') return route.fulfill({ json: snapshot })
    assert.equal(route.request().method(), 'PUT')
    const body = route.request().postDataJSON()
    writes.push(body)
    if (writes.length === 1) return route.fulfill({ status: 503 })
    const state = body.intent === 'watched' ? { completed: true, position_seconds: 0, duration_seconds: 0 } : null
    return route.fulfill({ json: { ...snapshot, outcome: 'applied', revision: writes.length, state } })
  })
  await page.getByText('Details', { exact: true }).click()
  await page.getByRole('button', { name: 'Mark as watched' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Mark as watched', { exact: true }).click()
  await dialog.getByRole('alert').waitFor()
  await dialog.getByText('Mark as watched', { exact: true }).click()
  await page.getByText('Watched', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Mark as unwatched' }).click()
  await dialog.getByText('Mark as unwatched', { exact: true }).click()
  await page.locator('[data-key=play]:focus').waitFor()
  await page.locator('[data-key=mark]').waitFor()
  assert.deepEqual(writes[0], writes[1])
  assert.notEqual(writes[1].mutation_id, writes[2].mutation_id)
  assert.deepEqual(writes.map(w => [w.intent, w.base_revision, w.expected_viewer]),
    [['watched', 0, 'viewer'], ['watched', 0, 'viewer'], ['reset', 2, 'viewer']])
  assert.equal(log.starts.length, 0)
})
