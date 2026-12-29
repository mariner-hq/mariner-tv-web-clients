import assert from 'node:assert/strict'
import { test } from 'node:test'
import { root, setup, timeline } from './party.mjs'
import { user } from './fixtures.mjs'

await test('a waiting viewer sees new rooms without a refresh and keeps focus', async t => {
  const { page, detail } = await setup(t)
  await page.clock.install()
  await page.route(root, route => route.fulfill({ json: [] }), { times: 1 })
  await page.locator('#watch-party').click()
  await page.getByText('No parties available').waitFor()
  await page.getByText('Back', { exact: true }).focus()
  await page.clock.fastForward(16000)
  await page.getByText(detail.item_title, { exact: true }).waitFor()
  assert.equal(await page.locator(':focus').innerText(), 'Back')
})

await test('two packaged clients share pause and resume without solo readers or progress', async t => {
  const alex = { ...user(), id: 'guest', username: 'alex', profile: { id: 'second', display_name: 'Alex' } }
  const [host, guest] = await Promise.all([setup(t, 'webos'), setup(t, 'tizen', alex)])
  const clients = [host, guest]
  const seats = [
    { user_id: 'viewer', display_name: 'Sam', connected: true, ready: true },
    { user_id: 'guest', display_name: 'Alex', connected: true, ready: true },
  ]
  const room = { ...host.detail, seats, state: 'live', transport: timeline(false, 41) }
  const actions = []
  for (const { page } of clients) {
    for (const suffix of ['', '/join']) {
      await page.route(`${root}/group${suffix}`, route => route.fulfill({ json: room }))
    }
    await page.route(`${root}/group/control`, async route => {
      const { action } = route.request().postDataJSON()
      actions.push(action)
      const transport = timeline(action === 'play', action === 'play' ? 41 : 42)
      await Promise.all(clients.map(client => client.page.evaluate(value => {
        globalThis.emit({ event: 'party.transport', transport: value })
      }, transport)))
      await route.fulfill({ status: 204 })
    })
    await page.locator('#watch-party').click()
    await page.getByRole('button', { name: /Join .*Alex/ }).click()
    await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .9)
  }
  await host.page.getByRole('button', { name: 'Play', exact: true }).click()
  await Promise.all(clients.map(({ page }) => page.waitForFunction(() => {
    const video = globalThis.document.querySelector('video')
    return !video.paused && video.currentTime > 1.1
  })))
  await guest.page.getByRole('button', { name: 'Pause', exact: true }).click()
  for (const { page, log } of clients) {
    await page.waitForFunction(() => {
      const video = globalThis.document.querySelector('video')
      return video.paused && Math.abs(video.currentTime - 2) < .1
    })
    await page.keyboard.press('Escape')
    await page.locator('#watch-party:focus').waitFor()
    assert.deepEqual(log, { starts: [], stops: [], saves: [] })
  }
  assert.deepEqual(actions, ['play', 'pause'])
})
