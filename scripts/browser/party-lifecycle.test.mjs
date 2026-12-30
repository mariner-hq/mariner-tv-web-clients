import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hold, join, root, setup, timeline } from './party.mjs'
import { home, movie } from './catalog.mjs'
import { server } from './fixtures.mjs'

await test('Home reads Continue Watching after the server saves the departing seat', async t => {
  const { page, detail, log } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(false, 42)
  await page.locator('#watch-party').click()
  await page.getByRole('button', { name: /Join .*Alex/ }).click()
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.readyState >= 2)
  const pending = await hold(page, `${root}/group/leave`)
  let saved = false
  await page.route(`${server}/api/v1/home`, route => route.fulfill({ json: home({
    continue_watching: [movie({ position_seconds: saved ? 42 : 12, duration_seconds: 120 })],
  }) }))
  await page.keyboard.press('Escape')
  const leave = await pending()
  await page.locator('article[data-page=home]').waitFor()
  saved = true
  await leave.fulfill({ status: 204 })
  const progress = page.locator('[data-row=continue] progress')
  assert.equal(await progress.evaluate(node => node.value), 42 / 120)
  assert.deepEqual(log, { starts: [], stops: [], saves: [] })
})

await test('playing video catches up after a clock gap without another room event', async t => {
  const { page, detail } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(true)
  await join(page)
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > 0)
  await page.evaluate(() => {
    globalThis.document.querySelector('video').playbackRate = 0
    const now = globalThis.performance.now.bind(globalThis.performance)
    globalThis.performance.now = () => now() + 3000
  })
  await page.waitForFunction(() => globalThis.document.querySelector('video').currentTime >= 3)
})

await test('a late Ready reply cannot evict a new participant', async t => {
  const { page, detail } = await setup(t)
  const pending = await hold(page, `${root}/group/ready`)
  await join(page)
  await page.getByRole('button', { name: 'Ready' }).click()
  const route = await pending()
  detail.seats[0].ready = true
  const seats = [...detail.seats, { user_id: 'friend', display_name: 'Alex', ready: true, connected: true }]
  await page.evaluate(seats => globalThis.emit({ event: 'party.updated', state: 'lobby', seats }), seats)
  await page.getByText('Alex · Ready').waitFor()
  await route.fulfill({ json: detail })
  await page.getByRole('status').filter({ hasNotText: /Ready/ }).waitFor({ state: 'hidden' })
  assert.ok(await page.getByText('Start', { exact: true }).isEnabled())
})

await test('Back after losing membership cannot release a replacement seat on another device', async t => {
  const { page } = await setup(t)
  await join(page)
  await page.getByRole('button', { name: 'Ready', disabled: false }).waitFor()
  await page.evaluate(() => {
    const send = globalThis.fetch
    globalThis.leaves = 0
    globalThis.fetch = (url, init) => {
      if (url.endsWith('/group/leave')) globalThis.leaves++
      return send(url, init)
    }
    globalThis.emit({ event: 'party.updated', state: 'lobby', seats: [] })
  })
  await page.getByText('Party ended').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[data-key=party]:focus').waitFor()
  assert.equal(await page.evaluate(() => globalThis.leaves), 0)
})

await test('Back during a slow join releases the late seat and keeps focus outside the room', async t => {
  const { page, detail } = await setup(t)
  const pending = await hold(page, `${root}/group/join`)
  await join(page)
  const route = await pending()
  await page.keyboard.press('Escape')
  await page.locator('[data-key=party]:focus').waitFor()
  const left = page.waitForRequest(`${root}/group/leave`)
  await route.fulfill({ json: detail })
  await left
  assert.equal(await page.evaluate(() => typeof globalThis.emit), 'undefined')
})

await test('Back during a slow reconnect cancels the new reader and leaves once', async t => {
  const { page, detail, log } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(true)
  const actions = []
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().startsWith(root)) actions.push(request.url())
  })
  await join(page)
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > 0)
  const snapshot = await hold(page, `${root}/group`)
  await page.evaluate(() => globalThis.drop())
  await page.getByText('Reconnecting…').waitFor()
  const route = await snapshot()
  assert.ok(await page.locator('video').evaluate(video => video.paused))
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  const left = page.waitForRequest(`${root}/group/leave`)
  await page.keyboard.press('Escape')
  await left
  await page.locator('[data-key=party]:focus').waitFor()
  assert.ok(await page.evaluate(() => globalThis.cancelled))
  await route.fulfill({ json: detail })
  assert.equal(await page.locator('video').count(), 0)
  assert.deepEqual(actions, [`${root}/group/join`, `${root}/group/leave`])
  assert.deepEqual(log, { starts: [], stops: [], saves: [] })
})

await test('a paused room corrects local clock drift without sending a seek', async t => {
  const { page, detail } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(false, 42)
  const controls = []
  page.on('request', request => {
    if (request.url().endsWith('/control')) controls.push(request.url())
  })
  await join(page)
  const video = page.locator('video')
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > 1)
  await video.evaluate(node => { node.currentTime = 0 })
  await page.waitForFunction(() => globalThis.document.querySelector('video').currentTime > 1)
  assert.deepEqual(controls, [])
})
