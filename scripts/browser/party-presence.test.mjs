import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hold, join, root, setup, timeline } from './party.mjs'

const friend = { user_id: 'friend', display_name: 'Alex', ready: true, connected: true }

for (const connected of [true, false]) {
  await test(`reuse a ${connected ? 'connected' : 'disconnected'} PC seat without removing it on Back`, async t => {
    const { page, detail } = await setup(t)
    const writes = []
    page.on('request', request => {
      if (request.method() === 'POST' && request.url().startsWith(root)) writes.push(request.url())
    })
    await page.route(`${root}/group/join`, route => route.fulfill({ status: 409 }))
    await page.route(`${root}/group`, route => route.fulfill({ json: {
      ...detail, seats: [{ ...detail.seats[0], connected }],
    } }), { times: 1 })
    await join(page)
    await page.getByRole('button', { name: 'Ready', disabled: false }).click()
    await page.getByText(/different account/).waitFor()
    assert.ok(await page.getByText('Start', { exact: true }).isDisabled())
    await page.keyboard.press('Escape')
    await page.locator('[data-key=party]:focus').waitFor()
    assert.deepEqual(writes, [`${root}/group/join`, `${root}/group/ready`])
  })
}

await test('a conflict without membership explains capacity and leaves Join focused for retry', async t => {
  const { page, detail } = await setup(t)
  await page.route(`${root}/group/join`, route => route.fulfill({ status: 409 }), { times: 1 })
  await page.route(`${root}/group`, route => route.fulfill({ json: { ...detail, seats: [friend] } }), { times: 1 })
  await join(page)
  assert.match(await page.getByRole('alert').innerText(), /full/)
  assert.equal(await page.evaluate(() => typeof globalThis.emit), 'undefined')
  await page.locator('.room-card:focus').press('Enter')
  await page.getByRole('button', { name: 'Ready', disabled: false }).waitFor()
})

await test('Back during conflict recovery cannot release an existing PC seat', async t => {
  const { page, detail } = await setup(t)
  await page.route(`${root}/group/join`, route => route.fulfill({ status: 409 }))
  const pending = await hold(page, `${root}/group`)
  await join(page)
  const snapshot = await pending()
  await page.keyboard.press('Escape')
  await page.locator('[data-key=party]:focus').waitFor()
  const writes = []
  page.on('request', request => {
    if (request.method() === 'POST') writes.push(request.url())
  })
  await snapshot.fulfill({ json: detail })
  await page.locator('[data-key=party]:focus').press('Enter')
  await page.locator('.room-card').waitFor()
  assert.deepEqual(writes, [])
  assert.equal(await page.evaluate(() => typeof globalThis.emit), 'undefined')
})

await test('a disconnected snapshot cannot enable Start before a fresh handshake', async t => {
  const { page, detail } = await setup(t)
  detail.seats[0].ready = true
  detail.seats.push(friend)
  const seats = [{ ...detail.seats[0], connected: false }, friend]
  await page.route(`${root}/group`, route => route.fulfill({ json: { ...detail, seats } }), { times: 1 })
  await join(page)
  await page.getByText('Reconnecting…').waitFor()
  assert.ok(await page.getByText('Start', { exact: true }).isDisabled())
  await page.getByRole('button', { name: 'Start', disabled: false }).waitFor()
})

await test('a new TV seat connects before Ready and renews presence after a late PC disconnect', async t => {
  const { page, detail } = await setup(t)
  detail.seats.push(friend)
  const seats = [{ ...detail.seats[0], connected: false }, friend]
  await page.route(`${root}/group/join`, route => route.fulfill({ json: { ...detail, seats } }))
  const pending = await hold(page, `${root}/group`)
  await join(page)
  const snapshot = await pending()
  await page.getByText(/Sam · Connecting/).waitFor()
  await snapshot.fulfill({ json: detail })
  await page.getByRole('button', { name: 'Ready', disabled: false }).click()
  const start = page.getByRole('button', { name: 'Start', disabled: false })
  await start.waitFor()
  const refreshed = page.waitForRequest(`${root}/group`)
  await page.evaluate(seats => globalThis.emit({ event: 'party.updated', state: 'lobby', seats }), seats)
  await page.getByText('Reconnecting…', { exact: true }).waitFor()
  await refreshed
  await start.click()
  await page.locator('video').waitFor()
})

await test('Start follows the winning participant when the live event was missed', async t => {
  const { page, detail } = await setup(t)
  detail.seats.push(friend)
  await page.route(`${root}/group/start`, route => {
    detail.state = 'live'
    detail.transport = timeline(false)
    return route.fulfill({ status: 409 })
  })
  await join(page)
  await page.getByRole('button', { name: 'Ready', disabled: false }).click()
  await page.getByRole('button', { name: 'Start' }).click()
  await page.locator('video').waitFor()
})
