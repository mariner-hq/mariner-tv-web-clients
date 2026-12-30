import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hold, join, root, setup, timeline } from './party.mjs'

async function visibility(page, hidden) {
  await page.evaluate(value => {
    Object.defineProperty(globalThis.document, 'hidden', { value, configurable: true })
    globalThis.document.dispatchEvent(new globalThis.Event('visibilitychange'))
  }, hidden)
}

await test('joining waits for confirmed membership before fetching the shared playlist', async t => {
  const { page, detail, log } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(true)
  const pending = await hold(page, `${root}/group`)
  const playlists = []
  page.on('request', request => {
    if (request.url().endsWith('master.m3u8')) playlists.push(request.url())
  })
  await join(page)
  const snapshot = await pending()
  await page.getByText('Reconnecting…').waitFor()
  await snapshot.fulfill({ status: 404 })
  await page.getByText('Party ended').waitFor()
  assert.deepEqual(playlists, [])
  assert.deepEqual(log, { starts: [], stops: [], saves: [] })
})

await test('a lost subscription invalidates its pending snapshot even with queued events', async t => {
  const { page, detail } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(true)
  const pending = await hold(page, `${root}/group`)
  const playlists = []
  page.on('request', request => {
    if (request.url().endsWith('master.m3u8')) playlists.push(request.url())
  })
  await join(page)
  const stale = await pending()
  const fresh = page.waitForRequest(`${root}/group`)
  const next = await hold(page, `${root}/group`)
  await page.evaluate(transport => {
    globalThis.emit({ event: 'party.transport', transport })
    globalThis.drop()
  }, timeline(true, 41, 'obsolete'))
  await fresh
  const replacement = await next()
  await stale.fulfill({ json: detail })
  await replacement.fulfill({ json: { ...detail, transport: timeline(false, 42, 'latest') } })
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.readyState >= 2)
  assert.equal(playlists.length, 1)
  assert.match(playlists[0], /latest\/master\.m3u8$/)
})

await test('a remote start during join replaces the pending lobby snapshot with the live room', async t => {
  const { page, detail, log } = await setup(t)
  const pending = await hold(page, `${root}/group`)
  await join(page)
  const snapshot = await pending()
  const lobby = { ...detail }
  // The server sets Live before broadcasting, so a second read sees the new session.
  detail.state = 'live'
  detail.transport = timeline(true)
  const refreshed = page.waitForRequest(`${root}/group`)
  await page.evaluate(transport => globalThis.emit({ event: 'party.live', transport }), detail.transport)
  await snapshot.fulfill({ json: lobby })
  await refreshed
  await page.getByRole('button', { name: 'Chat' }).click()
  await page.getByRole('textbox').waitFor()
  assert.deepEqual(log, { starts: [], stops: [], saves: [] })
})

await test('playing heartbeats during every room read do not prevent joining', async t => {
  const { page, detail } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(true)
  let reads = 0
  await page.route(`${root}/group`, async route => {
    reads++
    await page.evaluate(transport => globalThis.emit({ event: 'party.transport', transport }), timeline(true, 41))
    await route.fulfill({ json: detail })
  })
  await join(page)
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > 0)
  assert.equal(reads, 1)
})

await test('a queued Play cannot override a newer paused room snapshot', async t => {
  const { page, detail } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(false, 42)
  const pending = await hold(page, `${root}/group`)
  await join(page)
  const snapshot = await pending()
  await page.evaluate(transport => {
    globalThis.plays = 0
    const video = globalThis.document.querySelector('video')
    const play = video.play.bind(video)
    video.play = () => { globalThis.plays++; return play() }
    globalThis.emit({ event: 'party.transport', transport })
  }, timeline(true, 41))
  await snapshot.fulfill({ json: detail })
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.readyState >= 3)
  assert.equal(await page.evaluate(() => globalThis.plays), 0)
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor()
  await page.evaluate(transport => globalThis.emit({ event: 'party.transport', transport }), timeline(true, 42))
  await page.waitForFunction(() => !globalThis.document.querySelector('video').paused)
})

await test('a suspended TV reconnects to the new room timeline before resuming playback', async t => {
  const { page, detail, log } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(true)
  const commands = []
  page.on('request', request => {
    if (request.url().endsWith('/control')) commands.push(request.postDataJSON())
  })
  await join(page)
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > 0)
  const snapshot = await hold(page, `${root}/group`)
  await visibility(page, true)
  await page.waitForFunction(() => globalThis.cancelled && globalThis.document.querySelector('video').paused)
  await visibility(page, false)
  await page.getByText('Reconnecting…').waitFor()
  await page.keyboard.press('Space')
  assert.equal(await page.locator('video').evaluate(video => video.paused), true)
  const playlist = page.waitForRequest('**/replacement/master.m3u8')
  await (await snapshot()).fulfill({ json: { ...detail, transport: timeline(false, 42, 'replacement') } })
  await playlist
  await page.waitForFunction(() => {
    const video = globalThis.document.querySelector('video')
    return video.paused && video.readyState >= 2 && Math.abs(video.currentTime - 2) < .1
  })
  assert.deepEqual(commands, [])
  assert.deepEqual(log, { starts: [], stops: [], saves: [] })
})

await test('reconnecting keeps an unsent chat draft and deduplicates messages racing the snapshot', async t => {
  const { page, detail } = await setup(t)
  detail.state = 'live'
  detail.transport = timeline(false)
  await join(page)
  await page.waitForFunction(() => globalThis.document.querySelector('video')?.readyState >= 2)
  await page.getByRole('button', { name: 'Chat', exact: true }).click()
  const draft = page.locator('dialog input')
  await draft.fill('Still here')
  const pending = await hold(page, `${root}/group`)
  await visibility(page, true)
  await page.waitForFunction(() => globalThis.cancelled)
  await visibility(page, false)
  const snapshot = await pending()
  const message = { id: 8, user_id: 'friend', body: 'Welcome back', display_name: 'Alex' }
  await page.evaluate(row => {
    globalThis.emit({ event: 'party.chat', message: row })
    globalThis.emit({ event: 'party.chat', message: { ...row, id: 9, body: 'Ready now' } })
  }, message)
  await snapshot.fulfill({ json: { ...detail, recent_chat: [message] } })
  const history = page.getByRole('log')
  await history.getByText('Ready now').waitFor()
  assert.equal(await history.getByText('Welcome back').count(), 1)
  assert.equal(await draft.inputValue(), 'Still here')
  const sent = page.waitForRequest(`${root}/group/chat`)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  assert.deepEqual((await sent).postDataJSON(), { body: 'Still here', kind: 'text' })
})
