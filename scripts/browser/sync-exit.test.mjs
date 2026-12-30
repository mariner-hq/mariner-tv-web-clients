import assert from 'node:assert/strict'
import { test } from 'node:test'
import { player } from './playback.mjs'
import { server } from './fixtures.mjs'

for (const failure of ['disconnect', 'outage', 'invalid']) {
  await test(`Back during a pending progress write: ${failure}`, async t => {
    const { page, item } = await player(t)
    const snapshot = { viewer_id: 'viewer', version: 1, transport_read_only: true, revision: 3, outcome: 'current',
      state: { position_seconds: 45, duration_seconds: 120, completed: false } }
    const writes = []
    const pending = Promise.withResolvers()
    await page.route(`${item}/playback-sync`, route => {
      const request = route.request()
      if (request.method() === 'GET') return route.fulfill({ json: snapshot })
      if (request.method() === 'POST') return route.fulfill({ json: { ...snapshot, launch_id: 'first' } })
      writes.push(request.postDataJSON())
      if (writes.length === 1) return pending.resolve(route)
      if (failure === 'outage') return route.fulfill({ status: 503 })
      return route.fulfill({ json: { ...snapshot, outcome: 'duplicate', revision: 4 } })
    })
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .5)
    await page.keyboard.press('Space')
    const save = await pending.promise
    const home = page.waitForRequest(`${server}/api/v1/home`)
    await page.keyboard.press('Escape')
    await page.locator('article[data-page=home]').waitFor()
    if (failure === 'disconnect') await save.abort('connectionreset')
    else await save.fulfill({ status: failure === 'invalid' ? 422 : 503 })
    await home
    assert.equal(writes.length, failure === 'invalid' ? 1 : 2)
    if (writes.length > 1) assert.deepEqual(writes[1], writes[0])
  })
}
