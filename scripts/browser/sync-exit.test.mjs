import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextEpisode, player } from './playback.mjs'
import { server } from './fixtures.mjs'

function receipt(route, snapshot, failure, attempt) {
  if (failure !== 'disconnect' && attempt === 2) return route.fulfill({ status: 503 })
  if (failure === 'outage' && attempt === 3) return route.fulfill({ status: 503 })
  if (failure === 'rejected') return route.fulfill({ status: 422 })
  const outcome = failure === 'conflict' ? 'conflict' : 'duplicate'
  const viewer_id = failure === 'viewer change' ? 'other' : 'viewer'
  return route.fulfill({ json: { ...snapshot, outcome, viewer_id, revision: 4 } })
}

async function sync(page, item, failure) {
  const snapshot = { viewer_id: 'viewer', version: 1, transport_read_only: true, revision: 3, outcome: 'current',
    state: { position_seconds: 45, duration_seconds: 120, completed: false } }
  const writes = []
  const launches = []
  const pending = Promise.withResolvers()
  await page.route(`${item}/playback-sync`, route => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: snapshot })
    if (request.method() === 'POST') {
      launches.push(writes.length)
      const current = launches.length === 1 ? { launch_id: 'first' }
        : { launch_id: 'second', revision: 8, state: { ...snapshot.state, position_seconds: 72 } }
      return route.fulfill({ json: { ...snapshot, ...current } })
    }
    writes.push(request.postDataJSON())
    if (writes.length === 1) return pending.resolve(route)
    if (launches.length > 1) return route.fulfill({ json: { ...snapshot, outcome: 'applied', revision: 9 } })
    return receipt(route, snapshot, failure, writes.length)
  })
  return { writes, launches, pending }
}

for (const failure of ['disconnect', 'outage', 'invalid', 'duplicate', 'conflict', 'rejected', 'viewer change']) {
  await test(`Back during a pending progress write, then relaunch: ${failure}`, async t => {
    const { page, item, log } = await player(t)
    const { writes, launches, pending } = await sync(page, item, failure)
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
    await page.locator('[data-key=play]').click()
    if (failure === 'outage' || failure === 'viewer change') {
      const retry = page.getByRole('button', { name: 'Try again', exact: true })
      await retry.waitFor()
      assert.deepEqual(launches, [0])
      assert.deepEqual(writes[2], writes[0])
      await retry.click()
    }
    await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .5)
    const count = { invalid: 1, disconnect: 2, outage: 4 }[failure] ?? 3
    assert.deepEqual(launches, [0, count])
    assert.equal(log.starts[1].start_seconds, 72)
    for (const body of writes) assert.deepEqual(body, writes[0])
    const next = page.waitForRequest(request => request.url() === `${item}/playback-sync` && request.method() === 'PUT')
    await page.keyboard.press('Space')
    const body = (await next).postDataJSON()
    assert.equal(body.launch_id, 'second')
    assert.equal(body.base_revision, 8)
    assert.notEqual(body.mutation_id, writes[0].mutation_id)
    assert.deepEqual(log.saves, [])
  })
}

await test('an unresolved exit save stays with its title when the next episode launches', async t => {
  const { page, item, log } = await player(t)
  await nextEpisode(page)
  const { writes, pending, launches } = await sync(page, item, 'outage')
  const next = `${server}/api/v1/items/n`
  const methods = []
  await page.route(`${next}/playback-sync`, route => {
    methods.push(route.request().method())
    return route.fulfill({ json: { viewer_id: 'viewer', version: 1, transport_read_only: true, revision: 0,
      outcome: 'current', launch_id: 'episode', state: null } })
  })
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .5)
  await page.keyboard.press('Space')
  const save = await pending.promise
  const started = page.waitForRequest(request => request.url().startsWith(`${next}/hls?`))
  await page.getByText('Next episode').click()
  await page.getByText('Night Sky', { exact: true }).waitFor()
  await save.fulfill({ status: 503 })
  await started
  assert.deepEqual(methods, ['POST'])
  assert.deepEqual(launches, [0])
  assert.equal(writes.length, 2)
  assert.deepEqual(writes[1], writes[0])
  assert.deepEqual(log.saves, [])
})
